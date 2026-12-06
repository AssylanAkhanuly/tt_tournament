/* Карта состояния УМО (UMO6) ✳ (04.12.2026, NATIONAL.md «Карта состояния»; описание присланных карт врача —
   docs/refs/umo6-karta-vracha-2026-12-04.md). Врач сборной сам оценивает осмотр и вводит итог: по каждому из девяти
   блоков балл от 0 до 1, состояние и короткую заметку; подробности опоры и движения; три строки «Коротко» и план
   мероприятий. Сервер из этого считает только то, что следует из чисел: общий показатель (средневзвешенный балл
   восьми блоков × 100), потери по блокам и счётчики состояний. Сердце — допуск, в баллы не входит (так в карте врача).

   Чистая часть без базы: проверка ввода (`cleanCard`) и расчёт (`scoreCard`). */

export class UmoCardError extends Error {}

/** Веса блоков — из карты врача («Насколько блок важен для результата»), сам врач пометил их предварительными. */
export const WEIGHTS: Record<string, number> = {
  nutrition: 1.25, oxygen: 1, load: 1.5, support: 1.5, immune: 1, vision: 1.25, liver: 0.5, water: 0.75,
};
/** Порядок блоков — как в каталоге УМО и в карте врача; сердце седьмым. */
export const CARD_BLOCKS = ['nutrition', 'oxygen', 'load', 'support', 'immune', 'vision', 'heart', 'liver', 'water'] as const;

export const BLOCK_STATUSES = ['ok', 'watch', 'act'] as const; // в норме · внимание · вмешательство
export const HEART_STATUSES = ['cleared', 'checkup'] as const; // допуск · дообследование
export const LEVELS = ['none', 'minor', 'moderate', 'major'] as const; // находок нет · незначительно · умеренно · значимо
export const ZONES = ['neck', 'shoulder', 'back', 'knee'] as const;

export type BlockEntry = { score: number | null; status: string; note: string };
export type Zone = { level: string; note: string };
export type PlanRow = { what: string; when: string; done: boolean };
export interface UmoCard {
  blocks: Record<string, BlockEntry>;
  support: { history: string; pain: string; posture: string; zones: Record<string, Zone> };
  main: string;
  watch: string;
  actions: string;
  plan: PlanRow[];
  /** Допуск до (ГГГГ-ММ-ДД) и ограничение нагрузки со сроком ✳ 04.12.2026 — бывшие записи медкарты. */
  clearanceUntil: string | null;
  loadLimit: string;
  limitUntil: string | null;
}
export type UmoCardInput = Record<string, unknown>;

type Raw = Record<string, unknown>;
const obj = (v: unknown): Raw => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : {});
const str = (v: unknown, max: number, what: string) => {
  const s = v === null || v === undefined ? '' : String(v).trim();
  if ([...s].length > max) throw new UmoCardError(`${what} — не длиннее ${max} знаков.`);
  return s;
};
const oneOf = (v: unknown, allowed: readonly string[], message: string) => {
  const s = v === null || v === undefined ? '' : String(v);
  if (s && !allowed.includes(s)) throw new UmoCardError(message);
  return s;
};

function score(raw: unknown): number | null {
  const s = raw === null || raw === undefined ? '' : String(raw).trim().replace(',', '.');
  if (!s) return null;
  const n = Number(s);
  if (!/^\d*\.?\d+$|^\d+\.$/.test(s) || !(n >= 0 && n <= 1)) throw new UmoCardError('Балл блока — число от 0 до 1.');
  return Math.round(n * 1000) / 1000;
}

/** Проверить карту из ввода врача. Пустое — пустое, а не ошибка: карту заполняют частями. */
export function cleanCard(input: UmoCardInput): UmoCard {
  const blocksIn = obj(input.blocks);
  for (const code of Object.keys(blocksIn)) if (!(CARD_BLOCKS as readonly string[]).includes(code)) throw new UmoCardError(`Неизвестный блок: ${code}.`);
  const blocks: Record<string, BlockEntry> = {};
  for (const code of CARD_BLOCKS) {
    const b = obj(blocksIn[code]);
    const heart = code === 'heart';
    blocks[code] = {
      score: heart ? null : score(b.score),
      status: oneOf(b.status, heart ? HEART_STATUSES : BLOCK_STATUSES, 'Неизвестное состояние блока.'),
      note: str(b.note, 120, 'Заметка блока'),
    };
  }
  const s = obj(input.support);
  const z = obj(s.zones);
  const level = (v: unknown) => oneOf(v, LEVELS, 'Неизвестная выраженность.');
  const zones: Record<string, Zone> = {};
  for (const k of ZONES) zones[k] = { level: level(obj(z[k]).level), note: str(obj(z[k]).note, 200, 'Заметка зоны') };
  const planIn = Array.isArray(input.plan) ? input.plan : [];
  const plan = planIn
    .map((p) => ({ what: str(obj(p).what, 300, 'Мероприятие'), when: str(obj(p).when, 100, 'Срок'), done: obj(p).done === true }))
    .filter((p) => p.what);
  if (plan.length > 40) throw new UmoCardError('В плане — не больше 40 мероприятий.');
  return {
    blocks,
    support: { history: level(s.history), pain: level(s.pain), posture: level(s.posture), zones },
    main: str(input.main, 2000, '«Главное»'),
    watch: str(input.watch, 2000, '«Под наблюдением»'),
    actions: str(input.actions, 2000, '«Что делаем»'),
    plan,
    clearanceUntil: isoDay(input.clearanceUntil, '«Допуск до»'),
    loadLimit: str(input.loadLimit, 200, 'Ограничение нагрузки'),
    limitUntil: isoDay(input.limitUntil, 'Срок ограничения'),
  };
}

function isoDay(raw: unknown, what: string): string | null {
  const v = raw === null || raw === undefined ? '' : String(raw).trim();
  if (!v) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v + 'T00:00:00Z'))) throw new UmoCardError(`${what} — дата ГГГГ-ММ-ДД.`);
  return v;
}

const r1 = (x: number) => Math.round(x * 10) / 10;

/** Общий показатель = 100 × Σ(вес × балл) / Σ вес по блокам с баллом; потеря блока = 100 × вес × (1 − балл) / Σ вес. */
export function scoreCard(card: UmoCard) {
  const scored = Object.keys(WEIGHTS).filter((c) => card.blocks[c]?.score !== null && card.blocks[c]?.score !== undefined);
  const sumW = scored.reduce((a, c) => a + WEIGHTS[c], 0);
  const total = sumW ? r1((100 * scored.reduce((a, c) => a + WEIGHTS[c] * card.blocks[c].score!, 0)) / sumW) : null;
  const losses = scored
    .map((c) => ({ code: c, points: r1((100 * WEIGHTS[c] * (1 - card.blocks[c].score!)) / sumW) }))
    .sort((a, b) => b.points - a.points);
  const counts = { ok: 0, watch: 0, act: 0 };
  for (const c of Object.keys(WEIGHTS)) {
    const st = card.blocks[c]?.status as keyof typeof counts;
    if (st in counts) counts[st] += 1;
  }
  const fine = CARD_BLOCKS.filter((c) => c !== 'heart' && card.blocks[c]?.status === 'ok');
  return { total, losses, counts, fine };
}
