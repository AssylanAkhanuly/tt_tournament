import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

import type { Exec } from '../db/client';
import { siteLeader, sitePartner, siteSetting } from '../db/schema';
import { save } from '../files/storage';
import type { PartnerCategory } from '../site/partners';
import type { SiteContacts, SiteSocial } from '../site/settings';
import { CommandError, type Args, type Out } from './cli';

/* Перенос руководства, партнёров и контактов со старого сайта ✳ (03.12.2026, «ТЗ новый сайт» §13 «информация о
   Федерации, информация о руководстве»; SITE.md «Руководство, партнёры, баннер, контакты, поиск»).

   Запуск: `npm run manage -- import_old_site_federation [--media <папка public старого сайта>] [--dry-run]`.

   Источник — страницы нынешнего ttfrk.kz, снятые 03.12.2026: «Руководство федерации» (`/ru/federation`: четыре
   карточки и логотипы партнёров по разделам) и «Контакты» (`/ru/contacts`). В базе старого сайта (дамп Laravel)
   руководства и партнёров нет — они вписаны прямо в шаблон страницы, поэтому перечень здесь, а не разбором дампа.

   - Фото и логотипы: с `--media` файл ищется в этой папке по пути старого сайта (`assets/img/federation/…`) и
     кладётся в наше хранилище (`site/leaders/…`, `site/partners/…`); нет файла — остаётся адрес старого сайта, как
     у обложек перенесённых новостей.
   - Ссылок на сайты партнёров и биографий на старом сайте нет — поля пустые, их заполняет администратор.
   - **Повторный запуск ничего не перезаписывает**: строка руководства ищется по фамилии и имени, партнёр — по
     названию, настройка — по ключу; что уже есть (в том числе исправленное администратором), остаётся как есть,
     заводится только недостающее. Перенесённое сразу опубликовано: на старом сайте оно видно всем.
   - Точка на карте — наша (по адресу, приблизительно), подлежит уточнению федерацией. */

const ORIGIN = 'https://ttfrk.kz';

type Source = { file: string };

export const OLD_LEADERS: (Source & { lastName: string; firstName: string; position: string })[] = [
  { lastName: 'Касымбек', firstName: 'Женис Махмудович', position: 'Президент', file: 'assets/img/federation/kassymbek-2026.jpg' },
  { lastName: 'Калигожин', firstName: 'Жаннур Габиденович', position: 'Вице-президент', file: 'assets/img/federation/10.jpeg' },
  { lastName: 'Пак', firstName: 'Данил Вячеславович', position: 'Генеральный секретарь', file: 'assets/img/federation/5.jpg' },
  { lastName: 'Ахметов', firstName: 'Данияр Амантаевич', position: 'Исполнительный директор', file: 'assets/img/federation/akhmetov-2026.jpg' },
];

/** Разделы ttfrk.kz → категории: «Сотрудничество», «Генеральный партнер», «Официальный партнер», «Информационная
 *  поддержка» (= информационные партнёры ТЗ). Порядок внутри — как на странице. */
export const OLD_PARTNERS: (Source & { name: string; category: PartnerCategory })[] = [
  { name: 'Министерство туризма и спорта Республики Казахстан', category: 'cooperation', file: 'assets/img/cooperation/sport_min.png' },
  { name: 'ITTF — Международная федерация настольного тенниса', category: 'cooperation', file: 'assets/img/cooperation/1.png' },
  { name: 'ATTU — Азиатский союз настольного тенниса', category: 'cooperation', file: 'assets/img/cooperation/11.jpg' },
  { name: 'Национальный олимпийский комитет Республики Казахстан', category: 'cooperation', file: 'assets/img/cooperation/2.png' },
  { name: 'Samruk-Kazyna', category: 'general', file: 'assets/img/partners/sk.png' },
  { name: 'Sport Qory', category: 'general', file: 'assets/img/partners/sport_qory.png' },
  { name: 'ADD Capital', category: 'official', file: 'assets/img/partners/add.png' },
  { name: 'Halyk', category: 'official', file: 'assets/img/partners/halyk_bank.png' },
  { name: 'Allur', category: 'official', file: 'assets/img/partners/allur.png' },
  { name: 'Kazakhmys', category: 'official', file: 'assets/img/partners/kazakhmys.jpeg' },
  { name: 'ERG', category: 'official', file: 'assets/img/partners/erg.jpeg' },
  // Логотип новый (просьба федерации 28.12.2026) — из сборки, а не со старого сайта.
  { name: 'Qazsport', category: 'media', file: '/landing/partners/qazsport.png' },
  { name: 'Atameken Business', category: 'media', file: 'assets/img/support/ab.jpg' },
  { name: 'Sport+ Qazaqstan', category: 'media', file: 'assets/img/partners/sp.png' },
];

export const OLD_CONTACTS: SiteContacts = {
  address: 'Республика Казахстан, г. Астана, проспект Кабанбай батыра 47/1',
  phones: ['+7 (7172) 28 00 25', '+7 (7172) 76 96 29'],
  email: 'office@ttfrk.kz',
  // Наше, приблизительно по адресу; подлежит уточнению.
  lat: 51.096,
  lng: 71.408,
};

/** YouTube и Telegram — от владельца продукта (28.12.2026): на старом сайте их не было. */
export const OLD_SOCIAL: SiteSocial = { facebook: 'https://www.facebook.com/TTFRK', instagram: 'https://www.instagram.com/ttfrk/', youtube: 'https://www.youtube.com/@tt_kaz/videos', telegram: 'https://t.me/ttfrk_online', tiktok: '' };

async function image(media: string | null, dir: string, file: string, dry: boolean): Promise<string> {
  if (file.startsWith('/')) return file;
  const local = media ? path.join(media, ...file.split('/')) : null;
  if (local && existsSync(local)) return dry ? `${dir}/${path.basename(local)}` : save(dir, path.basename(local), new Uint8Array(readFileSync(local)));
  return `${ORIGIN}/${file}`;
}

export async function importOldSiteFederation(x: Exec, args: Args, out: Out) {
  const media = args.media ? path.resolve(args.media) : null;
  if (media && !existsSync(media)) throw new CommandError(`Нет папки ${media}`);
  const dry = args['dry-run'] === 'true';

  const leaders = await x.select().from(siteLeader);
  const leaderKey = (last: string, first: string) => `${last.trim().toLowerCase()}|${first.trim().toLowerCase()}`;
  const haveLeaders = new Set(leaders.map((l) => leaderKey(l.lastName, l.firstName)));
  let sort = Math.max(-1, ...leaders.map((l) => l.sort));
  let added = 0;
  for (const l of OLD_LEADERS) {
    if (haveLeaders.has(leaderKey(l.lastName, l.firstName))) continue;
    const photo = await image(media, 'site/leaders', l.file, dry);
    if (!dry) await x.insert(siteLeader).values({ id: randomUUID(), lastName: l.lastName, firstName: l.firstName, position: l.position, photo, sort: ++sort, isPublished: true });
    out(`  + руководство: ${l.lastName} ${l.firstName} — ${l.position}${photo.startsWith('http') ? ' (фото — адрес старого сайта)' : ''}`);
    added++;
  }
  out(`Руководство: добавлено ${added}, уже было ${OLD_LEADERS.length - added}`);

  const partners = await x.select().from(sitePartner);
  const haveNames = new Set(partners.map((p) => p.name.trim().toLowerCase()));
  sort = Math.max(-1, ...partners.map((p) => p.sort));
  added = 0;
  for (const p of OLD_PARTNERS) {
    if (haveNames.has(p.name.toLowerCase())) continue;
    const logo = await image(media, 'site/partners', p.file, dry);
    if (!dry) await x.insert(sitePartner).values({ id: randomUUID(), name: p.name, category: p.category, logo, sort: ++sort, isPublished: true });
    out(`  + партнёр: ${p.name} (${p.category})${logo.startsWith('http') ? ' (логотип — адрес старого сайта)' : ''}`);
    added++;
  }
  out(`Партнёры: добавлено ${added}, уже было ${OLD_PARTNERS.length - added}`);

  for (const [key, value] of [['contacts', OLD_CONTACTS], ['social', OLD_SOCIAL]] as const) {
    if (dry) continue;
    const r = await x.insert(siteSetting).values({ key, value }).onConflictDoNothing().returning({ key: siteSetting.key });
    out(r.length ? `Настройка «${key}» заполнена` : `Настройка «${key}» уже была — не тронута`);
  }
  if (dry) out('Пробный прогон: в базу ничего не записано');
  // Главная пересоберётся сама (раз в пять минут): вне Next её не пересобрать.
}
