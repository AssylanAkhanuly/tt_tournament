/* Показ для презентации ✳ (09.12.2026, просьба владельца продукта: «весь путь — публикация, заявка, турнир, рейтинг —
   по каждому случаю, с фото и баннерами»). Только локальная база: прод и превью не трогает.

   Запуск из front/ при запущенном dev-сервере (порт — DEMO_URL, по умолчанию http://localhost:3001):
     npx tsx --conditions=react-server --env-file-if-exists=.env.local scripts/presentation-demo.ts photos <файл с FAL_KEY>
     npx tsx --conditions=react-server --env-file-if-exists=.env.local scripts/presentation-demo.ts people
     npx tsx --conditions=react-server --env-file-if-exists=.env.local scripts/presentation-demo.ts run

   `photos` — портреты вымышленных людей (fal.ai) в media/avatars/demo-*.webp; ключ читается из файла и не печатается.
   `people` — учётки показа (пароли ниже — тестовые, только для локальной базы), рейтинговые карточки, фото.
   `run` — турниры показа через настоящие ручки сервера: публикация, заявки (тренеры с документами и сами
   спортсмены), допуск врача, расписание, матчи судьями стола, протокол, рейтинг (`settle_protocols`).
   Повторный `run` сносит турниры показа и возвращает рейтинг людей показа к стартовому. */

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { and, eq, inArray, isNotNull, sql } from 'drizzle-orm';

import { makePassword } from '../src/server/auth/password';
import { closeDatabase, db, type Exec } from '../src/server/db/client';
import {
  ratingRatingentry as entries,
  ratingRatingprofile as profiles,
  tournamentsTournament as tournaments,
  usersRole,
  usersUser,
} from '../src/server/db/pulled/schema';
import { createAthlete } from '../src/server/rating/services';
import { grantRole } from '../src/server/users/grants';

const BASE = process.env.DEMO_URL ?? 'http://localhost:3001';
/** Пароль учёток показа — из окружения: репозиторий открытый. */
const PASSWORD = process.env.DEMO_PASSWORD ?? '';
if (!PASSWORD) throw new Error('DEMO_PASSWORD не задан');
const AVATARS = path.join(process.cwd(), 'media', 'avatars');

// ── Люди показа (вымышленные) ─────────────────────────────────────────────────────────────────────────────────────

type Staff = { key: string; name: string; sex: 'm' | 'f'; age: number; roles: { kind: string; region?: string }[] };
type Athlete = { key: string; name: string; sex: 'm' | 'f'; year: number; region: string; rating: number };

const STAFF: Staff[] = [
  { key: 'admin', name: 'Гульнара Ахметова', sex: 'f', age: 45, roles: [{ kind: 'federation_admin' }, { kind: 'gsk_chairman' }] },
  { key: 'chief', name: 'Ерлан Касымов', sex: 'm', age: 52, roles: [{ kind: 'referee', region: 'Алматы' }] },
  { key: 'ref1', name: 'Марат Ибраев', sex: 'm', age: 38, roles: [{ kind: 'referee', region: 'Алматы' }] },
  { key: 'ref2', name: 'Светлана Ким', sex: 'f', age: 34, roles: [{ kind: 'referee', region: 'Астана' }] },
  { key: 'ref3', name: 'Нурлан Сатыбалдиев', sex: 'm', age: 41, roles: [{ kind: 'referee', region: 'Шымкент' }] },
  { key: 'ref4', name: 'Ольга Пак', sex: 'f', age: 36, roles: [{ kind: 'referee', region: 'Карагандинская область' }] },
  { key: 'doctor', name: 'Динара Абенова', sex: 'f', age: 39, roles: [{ kind: 'referee', region: 'Алматы' }] },
  { key: 'coach-almaty', name: 'Сергей Волков', sex: 'm', age: 48, roles: [{ kind: 'regional_head_coach', region: 'Алматы' }] },
  { key: 'coach-astana', name: 'Асхат Жунусов', sex: 'm', age: 44, roles: [{ kind: 'regional_head_coach', region: 'Астана' }] },
  { key: 'coach-karaganda', name: 'Виктор Мельников', sex: 'm', age: 55, roles: [{ kind: 'regional_head_coach', region: 'Карагандинская область' }] },
  { key: 'coach-shymkent', name: 'Бахыт Ермеков', sex: 'm', age: 50, roles: [{ kind: 'regional_head_coach', region: 'Шымкент' }] },
];

const R = ['Алматы', 'Астана', 'Карагандинская область', 'Шымкент'];
const MEN: [string, number][] = [
  ['Алмат Нурланов', 88], ['Данияр Серикбаев', 82], ['Ерасыл Жаксылыков', 77], ['Темирлан Абдрахманов', 73],
  ['Нурсултан Бекжанов', 70], ['Арман Тлеубаев', 66], ['Айбек Мухамеджанов', 63], ['Санжар Оспанов', 60],
  ['Рустем Кенжебаев', 57], ['Мирас Утепов', 54], ['Бауыржан Каиргельдин', 51], ['Олжас Сагындыков', 48],
  ['Ильяс Жумагулов', 45], ['Дамир Абилов', 42], ['Тимур Есенгалиев', 39], ['Аслан Байгожин', 36],
];
const WOMEN: [string, number][] = [
  ['Айгерим Тулегенова', 79], ['Камила Ержанова', 74], ['Дана Сейткали', 70], ['Мадина Ахметжанова', 66],
  ['Жанель Курманова', 62], ['Аружан Исмаилова', 58], ['Томирис Бекова', 55], ['Алина Шайхина', 51],
  ['Сабина Нурпеисова', 47], ['Диляра Оразбаева', 44], ['Асель Каримова', 41], ['Малика Досымова', 38],
];
const ATHLETES: Athlete[] = [
  ...MEN.map(([name, rating], i) => ({ key: `m${String(i + 1).padStart(2, '0')}`, name, sex: 'm' as const, year: 1998 + ((i * 3) % 11), region: R[i % 4], rating })),
  ...WOMEN.map(([name, rating], i) => ({ key: `f${String(i + 1).padStart(2, '0')}`, name, sex: 'f' as const, year: 1999 + ((i * 5) % 10), region: R[i % 4], rating })),
];

const email = (key: string) => `demo-${key}@fnt.local`;
const avatarName = (key: string) => `avatars/demo-${key}.webp`;

// ── photos: портреты fal.ai ───────────────────────────────────────────────────────────────────────────────────────

const LOOKS_M = ['short black hair', 'buzz cut', 'short wavy dark hair', 'neat side-parted hair', 'short hair and light stubble', 'curly short hair'];
const LOOKS_F = ['long black hair in a ponytail', 'shoulder-length dark hair', 'hair in a high bun', 'short bob haircut', 'long straight hair tied back', 'braided dark hair'];
const KITS = ['navy blue sports polo', 'light blue athletic t-shirt', 'white sports polo with navy collar', 'dark navy track jacket'];

/** Спортсмен — как настоящий теннисист ✳ (09.12.2026, просьба владельца продукта): форма, ракетка, зал. */
const POSES = [
  'holding a table tennis racket in front of the chest',
  'holding a racket and a white ball, ready to serve',
  'resting the racket on the shoulder, relaxed after a match',
  'in a ready stance with the racket raised, focused',
];
function athletePrompt(sex: 'm' | 'f', age: number, i: number) {
  const who = sex === 'm' ? 'man' : 'woman';
  const look = (sex === 'm' ? LOOKS_M : LOOKS_F)[i % 6];
  return `Candid sports photograph of a ${age}-year-old Central Asian Kazakh ${who} table tennis player, ${look}, wearing a ${KITS[i % 4]} `
    + `and sports shorts, ${POSES[i % 4]}, standing beside a blue table tennis table in an indoor competition hall with dark navy barriers, `
    + 'upper body framing, looking at the camera, natural hall lighting, background softly blurred, shot on a 35mm camera, '
    + 'realistic skin and fabric texture, no text, no letters, no logos, no watermark';
}

function portraitPrompt(sex: 'm' | 'f', age: number, i: number, staff: boolean) {
  const who = sex === 'm' ? 'man' : 'woman';
  const look = (sex === 'm' ? LOOKS_M : LOOKS_F)[i % 6];
  const outfit = staff ? (i % 2 ? 'dark navy blazer over a white shirt' : 'navy blue official polo shirt') : KITS[i % 4];
  return `Professional head and shoulders portrait photograph of a ${age}-year-old Central Asian Kazakh ${who}, ${look}, wearing a ${outfit}, `
    + 'plain light grey studio background, soft even studio lighting, looking at the camera with a calm confident expression, '
    + 'sharp focus, realistic skin texture, 85mm lens, no text, no logos, no watermark';
}

async function photos(keyFile: string) {
  const line = readFileSync(keyFile, 'utf8').split(/\r?\n/).find((l) => l.startsWith('FAL_KEY='));
  const KEY = line?.slice('FAL_KEY='.length).trim().replace(/^["']|["']$/g, '');
  if (!KEY) throw new Error('FAL_KEY not found');
  const sharp = (await import('sharp')).default;
  await mkdir(AVATARS, { recursive: true });
  const jobs = [
    ...STAFF.map((s, i) => ({ key: s.key, prompt: portraitPrompt(s.sex, s.age, i, true) })),
    ...ATHLETES.map((a, i) => ({ key: a.key, prompt: athletePrompt(a.sex, 2026 - a.year, i) })),
  ].filter((j) => !existsSync(path.join(process.cwd(), 'media', avatarName(j.key))));
  const one = async (j: { key: string; prompt: string }) => {
    // Ultra в «сыром» режиме — меньше глянца «нарисованного» снимка.
    const res = await fetch('https://fal.run/fal-ai/flux-pro/v1.1-ultra', {
      method: 'POST', headers: { Authorization: `Key ${KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: j.prompt, aspect_ratio: '1:1', raw: true, num_images: 1, output_format: 'jpeg', safety_tolerance: '2' }),
    });
    const body = (await res.json().catch(() => ({}))) as { images?: { url: string }[] };
    if (!res.ok || !body.images?.[0]) throw new Error(`${j.key}: ${res.status} ${JSON.stringify(body).slice(0, 200)}`);
    const img = Buffer.from(await (await fetch(body.images[0].url)).arrayBuffer());
    await writeFile(path.join(process.cwd(), 'media', avatarName(j.key)), await sharp(img).resize(512, 512).webp({ quality: 84 }).toBuffer());
    console.log('photo', j.key);
  };
  for (let i = 0; i < jobs.length; i += 4) await Promise.all(jobs.slice(i, i + 4).map(one));
  console.log('photos done:', jobs.length);
}

// ── headshots: аватары как у WTT — портрет в форме сборной без фона ✳ (09.12.2026, образец владельца продукта) ──────

const JERSEYS = ['sky blue table tennis jersey with navy sleeves', 'navy blue table tennis jersey with sky blue stripes', 'white table tennis jersey with sky blue and navy panels'];

function headshotPrompt(sex: 'm' | 'f', age: number, i: number) {
  const who = sex === 'm' ? 'man' : 'woman';
  const look = (sex === 'm' ? LOOKS_M : LOOKS_F)[i % 6];
  return `Official tournament athlete headshot of a ${age}-year-old Central Asian Kazakh ${who} table tennis player, ${look}, `
    + `wearing a plain ${JERSEYS[i % 3]} without any emblem, badge or print, head and shoulders, facing the camera, confident slight smile, plain white studio background, `
    + 'even soft studio lighting, sharp focus, realistic skin texture, professional sports federation player profile photo, '
    + 'no text, no letters, no numbers, no logos, no watermark';
}

async function headshots(keyFile: string, only?: string) {
  const line = readFileSync(keyFile, 'utf8').split(/\r?\n/).find((l) => l.startsWith('FAL_KEY='));
  const KEY = line?.slice('FAL_KEY='.length).trim().replace(/^["']|["']$/g, '');
  if (!KEY) throw new Error('FAL_KEY not found');
  const sharp = (await import('sharp')).default;
  const fal = async (model: string, input: unknown) => {
    const res = await fetch(`https://fal.run/${model}`, { method: 'POST', headers: { Authorization: `Key ${KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
    const body = (await res.json().catch(() => ({}))) as { images?: { url: string }[]; image?: { url: string } };
    if (!res.ok) throw new Error(`${model} ${res.status}: ${JSON.stringify(body).slice(0, 200)}`);
    return body;
  };
  const jobs = ATHLETES.map((a, i) => ({ a, i })).filter(({ a }) => !only || a.key === only);
  const one = async ({ a, i }: { a: Athlete; i: number }) => {
    const gen = await fal('fal-ai/flux-pro/v1.1-ultra', { prompt: headshotPrompt(a.sex, 2026 - a.year, i), aspect_ratio: '1:1', raw: true, num_images: 1, output_format: 'jpeg', safety_tolerance: '2' });
    const cut = await fal('fal-ai/birefnet', { image_url: gen.images![0].url, model: 'General Use (Heavy)', output_format: 'png' });
    const png = Buffer.from(await (await fetch(cut.image!.url)).arrayBuffer());
    // Голова и плечи по центру круга: обрезка по границам силуэта, квадрат от макушки.
    const trimmed = await sharp(png).trim().toBuffer({ resolveWithObject: true });
    const { width, height } = trimmed.info;
    const side = Math.min(width, height);
    const left = Math.max(0, Math.round((width - side) / 2));
    const square = await sharp(trimmed.data).extract({ left, top: 0, width: side, height: Math.min(side, height) }).toBuffer();
    const framed = await sharp(square).resize(480, 480, { fit: 'contain', position: 'top', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .extend({ top: 32, bottom: 0, left: 16, right: 16, background: { r: 0, g: 0, b: 0, alpha: 0 } }).resize(512, 512, { fit: 'cover', position: 'top' })
      .webp({ quality: 88, alphaQuality: 90 }).toBuffer();
    await writeFile(path.join(process.cwd(), 'media', avatarName(a.key)), framed);
    console.log('headshot', a.key);
  };
  for (let k = 0; k < jobs.length; k += 4) await Promise.all(jobs.slice(k, k + 4).map(one));
  console.log('headshots done:', jobs.length);
}

// ── figures: снимок «в рост» для шапки профиля — тот же человек, что на аватаре (FLUX Kontext по аватару) ──────────────

const figureName = (key: string) => `avatars/demo-${key}-figure.webp`;

async function figures(keyFile: string, only?: string) {
  const line = readFileSync(keyFile, 'utf8').split(/\r?\n/).find((l) => l.startsWith('FAL_KEY='));
  const KEY = line?.slice('FAL_KEY='.length).trim().replace(/^["']|["']$/g, '');
  if (!KEY) throw new Error('FAL_KEY not found');
  const sharp = (await import('sharp')).default;
  const fal = async (model: string, input: unknown) => {
    const res = await fetch(`https://fal.run/${model}`, { method: 'POST', headers: { Authorization: `Key ${KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
    const body = (await res.json().catch(() => ({}))) as { images?: { url: string }[]; image?: { url: string } };
    if (!res.ok) throw new Error(`${model} ${res.status}: ${JSON.stringify(body).slice(0, 200)}`);
    return body;
  };
  const jobs = ATHLETES.filter((a) => !only || a.key === only);
  const one = async (a: Athlete) => {
    const head = path.join(process.cwd(), 'media', avatarName(a.key));
    if (!existsSync(head)) return;
    const white = await sharp(head).flatten({ background: '#ffffff' }).png().toBuffer();
    const gen = await fal('fal-ai/flux-pro/kontext', {
      image_url: 'data:image/png;base64,' + white.toString('base64'), aspect_ratio: '2:3', output_format: 'png', safety_tolerance: '2',
      // Как контур-заглушка ✳ (09.12.2026, просьба владельца продукта): от головы до бёдер, ракетка у груди лицом к камере.
      prompt: 'Show this exact same person from the head down to the hips, standing upright facing the camera, holding a table tennis paddle '
        + 'in front of the chest with one hand: a round red rubber face with a short wooden handle, the red face turned fully toward the camera '
        + 'and clearly visible, wearing the same jersey, no logos or brand marks anywhere, plain white studio background, even soft studio '
        + 'lighting, keep the face and hairstyle identical',
    });
    const cut = await fal('fal-ai/birefnet', { image_url: gen.images![0].url, model: 'General Use (Heavy)', output_format: 'png' });
    const png = Buffer.from(await (await fetch(cut.image!.url)).arrayBuffer());
    const out = await sharp(await sharp(png).trim().toBuffer()).resize({ height: 960 }).webp({ quality: 86, alphaQuality: 90 }).toBuffer();
    await writeFile(path.join(process.cwd(), 'media', figureName(a.key)), out);
    console.log('figure', a.key);
  };
  for (let k = 0; k < jobs.length; k += 4) await Promise.all(jobs.slice(k, k + 4).map(one));
  console.log('figures done:', jobs.length);
}

// ── people: учётки, роли, карточки, фото ──────────────────────────────────────────────────────────────────────────

async function userByEmail(x: Exec, mail: string) {
  const [u] = await x.select().from(usersUser).where(sql`lower(${usersUser.email}) = ${mail}`).limit(1);
  return u ?? null;
}

async function people() {
  const x = db();
  const avatarOf = (key: string) => (existsSync(path.join(process.cwd(), 'media', avatarName(key))) ? avatarName(key) : null);
  for (const s of STAFF) {
    let u = await userByEmail(x, email(s.key));
    if (!u) {
      [u] = await x.insert(usersUser).values({
        id: crypto.randomUUID(), phone: 'demo-' + crypto.randomUUID().slice(0, 8), name: s.name, email: email(s.key), password: makePassword(PASSWORD),
        isActive: true, isStaff: false, isSuperuser: false, createdAt: new Date().toISOString(), avatar: null,
      }).returning();
    }
    await x.update(usersUser).set({ name: s.name, avatar: avatarOf(s.key) }).where(eq(usersUser.id, u.id));
    for (const r of s.roles) await grantRole(x, u.id, { kind: r.kind, region: r.region ?? null }, null);
    console.log('staff', s.name);
  }
  for (const a of ATHLETES) {
    let u = await userByEmail(x, email(a.key));
    if (!u) {
      const id = await createAthlete(x, { name: a.name, sex: a.sex, birthYear: a.year, region: a.region, origin: 'legacy', legacy: a.rating } as never);
      // Пароль — только новой учётке: смена хеша закрыла бы открытые сессии показа.
      await x.update(usersUser).set({ email: email(a.key), password: makePassword(PASSWORD) }).where(eq(usersUser.id, id));
      u = (await userByEmail(x, email(a.key)))!;
    }
    const figure = existsSync(path.join(process.cwd(), 'media', figureName(a.key))) ? figureName(a.key) : null;
    await x.update(usersUser).set({ avatar: avatarOf(a.key), figure }).where(eq(usersUser.id, u.id));
    await grantRole(x, u.id, { kind: 'player' }, null);
    console.log('athlete', a.name);
  }
}

// ── run: турниры через ручки сервера ──────────────────────────────────────────────────────────────────────────────

class Session {
  cookies = new Map<string, string>();
  constructor(public who: string) {}
  async req<T = unknown>(method: string, url: string, body?: unknown): Promise<T> {
    const headers: Record<string, string> = { cookie: [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ') };
    let payload: BodyInit | undefined;
    if (body instanceof FormData) payload = body;
    else if (body !== undefined) { headers['content-type'] = 'application/json'; payload = JSON.stringify(body); }
    const res = await fetch(BASE + url, { method, headers, body: payload, redirect: 'manual' });
    for (const c of res.headers.getSetCookie()) {
      const [pair] = c.split(';');
      const i = pair.indexOf('=');
      this.cookies.set(pair.slice(0, i), pair.slice(i + 1));
    }
    const text = await res.text();
    if (!res.ok) throw new Error(`${this.who} ${method} ${url} → ${res.status}: ${text.slice(0, 400)}`);
    return (text ? JSON.parse(text) : null) as T;
  }
}

const sessions = new Map<string, Session>();
async function as(key: string) {
  let s = sessions.get(key);
  if (!s) {
    s = new Session(key);
    await s.req('POST', '/api/auth/login/email/', { email: email(key), password: PASSWORD });
    sessions.set(key, s);
  }
  return s;
}

const NAMES = [
  'Кубок Федерации 2026', 'Чемпионат РК среди женщин', 'Открытое первенство Астаны', 'Кубок Карагандинской области', 'Первенство РК среди юниоров',
  'Показ: заявка с документами',
];

type Person = { id: string; name: string } | null;
type SMatch = { id: number; stage: string; status: string; referee: Person; player1: Person; player2: Person };

let seed = 7;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);

/** Счёт партии: победитель до 11 (иногда больше-меньше), проигравший — от 3 до 9 или на балансе. */
function game(win: boolean): [number, number] {
  const close = rnd() < 0.2;
  const lose = close ? 10 + Math.floor(rnd() * 3) : 3 + Math.floor(rnd() * 7);
  const w = close ? lose + 2 : 11;
  return win ? [w, lose] : [lose, w];
}

/** Матч целиком: сильнейший по рейтингу чаще выигрывает; партии по одной, потом «Подтвердить». */
async function playMatch(tid: string, m: SMatch, rating: Map<string, number>, stopAfter?: number) {
  const ref = m.referee ? keyOf.get(m.referee.id) : 'chief';
  const s = await as(ref ?? 'chief');
  const r1 = rating.get(m.player1!.id) ?? 50, r2 = rating.get(m.player2!.id) ?? 50;
  const p1wins = rnd() < 0.5 + (r1 - r2) / 120;
  const url = `/api/tournaments/${tid}/group-matches/${m.id}/scoring/`;
  let a = 0, b = 0, n = 0;
  while (a < 3 && b < 3) {
    if (stopAfter !== undefined && n >= stopAfter) return;
    const winGame = rnd() < (p1wins ? 0.72 : 0.28);
    const [g1, g2] = game(winGame);
    // Последняя партия — за победителем матча.
    const fix = (p1wins && b === 2 && !winGame && a < 3) || (!p1wins && a === 2 && winGame && b < 3);
    const [x1, x2] = fix ? game(p1wins) : [g1, g2];
    await s.req('POST', url, { action: 'game', a: x1, b: x2 });
    if (x1 > x2) a++; else b++;
    n++;
  }
  await s.req('POST', url, { action: 'submit' });
}

const keyOf = new Map<string, string>();

/** Одностраничный PDF «справки» для документов заявки. */
const PDF = Buffer.from(
  [
    '%PDF-1.4',
    '1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj',
    '2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj',
    '3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj',
    '4 0 obj<</Length 58>>stream',
    'BT /F1 18 Tf 72 760 Td (Medical certificate 027/u) Tj ET',
    'endstream endobj',
    '5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj',
    'trailer<</Root 1 0 R>>',
    '%%EOF',
  ].join('\n'),
);

type Case = {
  name: string; description: string; format: string; groupSize?: number; template: string; sex: '' | 'm' | 'f';
  start: string; end: string; city: string; region: string; venue: string; level: string; documents: boolean; quota?: number;
  coaches?: { coach: string; athletes: string[] }[]; self?: string[]; deny?: [string, string][];
  refs: string[]; tables: number; stage: 'applications' | 'live' | 'finished';
};

const CASES: Case[] = [
  {
    name: 'Кубок Федерации 2026', description: 'Главный республиканский старт сезона. Заявки — старшие тренеры регионов, с документами на каждого спортсмена.',
    format: 'single_elimination', template: 'main_start', sex: 'm', start: '2026-11-14', end: '2026-11-15', city: 'Алматы', region: 'Алматы',
    venue: 'Дворец спорта им. Балуана Шолака', level: 'top', documents: true, quota: 4,
    coaches: R.map((reg, i) => ({ coach: ['coach-almaty', 'coach-astana', 'coach-karaganda', 'coach-shymkent'][i], athletes: ATHLETES.filter((a) => a.sex === 'm' && a.region === reg).map((a) => a.key) })),
    refs: ['ref1', 'ref2', 'ref3', 'ref4'], tables: 4, stage: 'finished',
  },
  {
    name: 'Чемпионат РК среди женщин', description: 'Открытый республиканский турнир. Спортсменки подают заявку сами; группы по протоколу «Ш4».',
    format: 'groups', groupSize: 4, template: 'open', sex: 'f', start: '2026-11-21', end: '2026-11-22', city: 'Астана', region: 'Астана',
    venue: 'Спортивный комплекс «Сарыарка»', level: 'republic', documents: false,
    self: ATHLETES.filter((a) => a.sex === 'f').slice(0, 9).map((a) => a.key), deny: [['f09', 'Справка 027/у просрочена']],
    refs: ['ref2', 'ref4'], tables: 2, stage: 'finished',
  },
  {
    name: 'Открытое первенство Астаны', description: 'Сетка «до двух поражений» по листу федерации.',
    format: 'double_elimination', template: 'open', sex: 'm', start: '2026-11-28', end: '2026-11-29', city: 'Астана', region: 'Астана',
    venue: 'Ледовый дворец «Алау», зал настольного тенниса', level: 'region', documents: false,
    self: ATHLETES.filter((a) => a.sex === 'm').slice(4, 12).map((a) => a.key),
    refs: ['ref1', 'ref3'], tables: 2, stage: 'finished',
  },
  {
    name: 'Кубок Карагандинской области', description: 'Идёт сейчас: группы по «Ш4», плей-офф после групп.',
    format: 'groups', groupSize: 4, template: 'open', sex: 'm', start: '2026-12-09', end: '2026-12-10', city: 'Караганда', region: 'Карагандинская область',
    venue: 'Спорткомплекс «Шахтёр»', level: 'region', documents: false,
    self: ATHLETES.filter((a) => a.sex === 'm').slice(0, 8).map((a) => a.key),
    refs: ['ref1', 'ref2', 'ref3', 'ref4'], tables: 4, stage: 'live',
  },
  {
    name: 'Первенство РК среди юниоров', description: 'Приём заявок открыт: тренеры регионов заявляют спортсменов с документами.',
    format: 'single_elimination', template: 'main_start', sex: 'f', start: '2026-12-19', end: '2026-12-20', city: 'Шымкент', region: 'Шымкент',
    venue: 'Дворец спорта «Шымкент Арена»', level: 'republic', documents: true, quota: 4,
    coaches: [
      { coach: 'coach-almaty', athletes: ATHLETES.filter((a) => a.sex === 'f' && a.region === 'Алматы').map((a) => a.key) },
      { coach: 'coach-astana', athletes: ATHLETES.filter((a) => a.sex === 'f' && a.region === 'Астана').map((a) => a.key) },
    ],
    deny: [['f06', 'Нет допуска врачебно-физкультурного диспансера']],
    refs: ['ref1', 'ref2'], tables: 2, stage: 'applications',
  },
];

async function reset() {
  const x = db();
  const demo = await x.select({ id: usersUser.id }).from(usersUser).where(sql`${usersUser.email} like 'demo-%@fnt.local'`);
  const ids = demo.map((u) => u.id);
  await x.delete(tournaments).where(inArray(tournaments.name, NAMES));
  if (ids.length) {
    const profileIds = (await x.select({ id: profiles.id }).from(profiles).where(inArray(profiles.userId, ids))).map((p) => p.id);
    // Строки турниров; стартовая строка переноса (без турнира) остаётся.
    if (profileIds.length) await x.delete(entries).where(and(inArray(entries.profileId, profileIds), isNotNull(entries.tournamentId)));
    await x.update(profiles).set({ value: sql`${profiles.startValue}`, matchesPlayed: 0, wins: 0, losses: 0, noShows: 0, lastMatchAt: null }).where(inArray(profiles.userId, ids));
    await x.delete(usersRole).where(and(inArray(usersRole.userId, ids), eq(usersRole.scope, 'tournament')));
  }
}

async function runCase(c: Case, rating: Map<string, number>, ids: Map<string, string>) {
  const admin = await as('admin');
  const t = await admin.req<{ id: string }>('POST', '/api/tournaments/', {
    name: c.name, description: c.description, starts_at: `${c.start}T10:00:00+05:00`, ends_at: c.end, format: c.format,
    ...(c.groupSize ? { group_size: c.groupSize } : {}), template: c.template,
  });
  const id = t.id;
  await admin.req('PATCH', `/api/tournaments/${id}/update/`, {
    region: c.region, city: c.city, venue: c.venue, games_to_win: 3, level: c.level, is_rating: true, sex: c.sex,
    documents_required: c.documents, annual_fee_required: false, ...(c.quota ? { region_quota: c.quota } : {}),
  });
  const add = (key: string, position: string) => admin.req('POST', `/api/tournaments/${id}/referees/`, { user_id: ids.get(key), position });
  await add('chief', 'chief_referee');
  await add('doctor', 'competition_doctor');
  for (const r of c.refs) await add(r, 'referee');
  await admin.req('PATCH', `/api/tournaments/${id}/player-recruitment/`, { open: true });
  await admin.req('POST', '/api/tournaments/publish/', { ids: [id], note: 'Положение утверждено' });

  // Заявки: тренеры — с документом на каждого; спортсмены — сами.
  const pdf = PDF;
  for (const g of c.coaches ?? []) {
    const coach = await as(g.coach);
    if (c.documents) {
      for (const k of g.athletes) {
        const form = new FormData();
        form.append('athlete', ids.get(k)!);
        form.append('file', new Blob([pdf], { type: 'application/pdf' }), `Справка 027у — ${ATHLETES.find((a) => a.key === k)!.name}.pdf`);
        await coach.req('POST', `/api/tournaments/${id}/application-documents/`, form);
      }
    }
    await coach.req('POST', `/api/tournaments/${id}/applications/`, { as: 'regional_head_coach', athlete_ids: g.athletes.map((k) => ids.get(k)) });
  }
  for (const k of c.self ?? []) {
    const me = await as(k);
    await me.req('POST', `/api/tournaments/${id}/applications/`, { as: 'self', athlete_ids: [ids.get(k)] });
  }

  // Допуск врача: все, кроме отказанных; у турнира на приёме — половина ещё ждёт.
  const doctor = await as('doctor');
  const entered = [...(c.coaches ?? []).flatMap((g) => g.athletes), ...(c.self ?? [])];
  const deny = new Map(c.deny ?? []);
  for (const [i, k] of entered.entries()) {
    if (c.stage === 'applications' && i % 2 === 1 && !deny.has(k)) continue;
    await doctor.req('POST', `/api/tournaments/${id}/medical/`, deny.has(k)
      ? { user_id: ids.get(k), status: 'denied', note: deny.get(k) }
      : { user_id: ids.get(k), status: 'admitted', note: '' });
  }
  console.log(`${c.name}: заявки ${entered.length}, отказ врача ${deny.size}`);
  if (c.stage === 'applications') return;

  await admin.req('PATCH', `/api/tournaments/${id}/player-recruitment/`, { open: false });
  const chief = await as('chief');
  await chief.req('POST', `/api/tournaments/${id}/schedule/build/`, { tables: c.tables, match_minutes: 30, days: [{ date: c.start, start: '10:00', end: '19:00' }, { date: c.end, start: '10:00', end: '17:00' }] });
  await chief.req('POST', `/api/tournaments/${id}/schedule/submit/`);
  await admin.req('POST', `/api/tournaments/${id}/schedule/finalize/`);

  const schedule = async () => (await admin.req<{ matches: SMatch[] }>('GET', `/api/tournaments/${id}/schedule/`)).matches;
  const ready = (m: SMatch) => m.status !== 'finished' && m.player1 && m.player2;
  if (c.stage === 'live') {
    // Сыграна часть групп; два матча идут прямо сейчас.
    const open = (await schedule()).filter(ready);
    const done = Math.floor(open.length * 0.55);
    for (const m of open.slice(0, done)) await playMatch(id, m, rating);
    for (const [i, m] of open.slice(done, done + 2).entries()) await playMatch(id, m, rating, i + 1);
    console.log(`${c.name}: идёт, сыграно ${done}`);
    return;
  }
  for (let guard = 0; guard < 40; guard++) {
    const open = (await schedule()).filter(ready);
    if (!open.length) break;
    for (const m of open) await playMatch(id, m, rating);
  }
  await chief.req('POST', `/api/tournaments/${id}/protocol/close/`);
  console.log(`${c.name}: сыгран, протокол закрыт`);
}

async function run() {
  await reset();
  const x = db();
  const all = await x.select({ id: usersUser.id, email: usersUser.email }).from(usersUser).where(sql`${usersUser.email} like 'demo-%@fnt.local'`);
  const ids = new Map(all.map((u) => [u.email!.slice(5, -10), u.id]));
  for (const [k, v] of ids) keyOf.set(v, k);
  const rating = new Map(ATHLETES.map((a) => [ids.get(a.key)!, a.rating]));
  for (const c of CASES) await runCase(c, rating, ids);
  // Сутки после закрытия протокола «прошли» — турниры завершаются, рейтинг пересчитывается.
  const tsx = path.resolve(process.cwd(), 'node_modules/tsx/dist/cli.mjs');
  console.log(execFileSync(process.execPath, [tsx, '--conditions=react-server', '--env-file-if-exists=.env.local', 'scripts/manage.ts', 'settle_protocols', '--as-of', new Date(Date.now() + 25 * 3600_000).toISOString()], { encoding: 'utf8' }));
}

async function main() {
  const [cmd, arg] = process.argv.slice(2);
  try {
    if (cmd === 'photos') await photos(arg);
    else if (cmd === 'headshots') await headshots(arg, process.argv[4]);
    else if (cmd === 'figures') await figures(arg, process.argv[4]);
    else if (cmd === 'people') await people();
    else if (cmd === 'run') await run();
    else console.log('photos <файл с FAL_KEY> | people | run');
  } finally {
    await closeDatabase();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
