/* Календарь сайта — чистая модель ✳ (03.12.2026, «ТЗ новый сайт» — «Раздел соревнования», «Раздел Календарь»;
   SITE.md «Соревнования, календарь, результаты, сборные»). Без базы и без `server-only`: этими же подписями и
   правилами пользуются и сервер (`calendar.ts`), и страницы сайта.

   - **Категории сайта** ✳ 24.12.2026 — три из структуры сайта федерации от 19.12.2026 («Главные республиканские
     турниры», «Открытые республиканские турниры», «Евразийская лига настольного тенниса») и «Другие» для того, что в них
     не ложится (международные старты, УТС — открытый вопрос 3 в docs/refs/struktura-sayta-2026-12-19.md). Берётся из
     вида соревнования турнира (ADMISSION.md: `main_start` → главные, `open` → открытые, `eurasian_league` → лига); у
     турнира без вида — по названию (`inferCategory`, правило наше). До 24.12.2026 категорий было семь по ТЗ сайта.
   - **Команда** — основная, пара или сурдо (`shared/lib/divisions`), поле турнира (миграция 0028).
   - **Возрастные группы фильтра** — по верхней границе возраста турнира. Границы наши (ТЗ сайта говорит только
     «по возрастным группам»): до 13, до 15 (кадеты), до 17, до 19 (юниоры), до 21 (молодёжь), без верхней границы —
     взрослые; «до 17» добавлена 24.12.2026 по структуре сайта («до 19/17», «до 15/13»). Подлежит утверждению федерацией.
   - **Состояние** — «Предстоит», «Идёт», «Завершён»; отменённый — отдельной отметкой поверх состояния по датам. */

import { isDivision, type Division } from '../../shared/lib/divisions';

export const SITE_CATEGORIES = ['main', 'open', 'league', 'other'] as const;
export type SiteCategory = (typeof SITE_CATEGORIES)[number];

export const SITE_CATEGORY_LABEL: Record<SiteCategory, string> = {
  main: 'Главные республиканские',
  open: 'Открытые республиканские',
  league: 'Евразийская лига',
  other: 'Другие',
};

export const isSiteCategory = (v: unknown): v is SiteCategory => typeof v === 'string' && (SITE_CATEGORIES as readonly string[]).includes(v);

export const AGE_BANDS = ['adult', 'u21', 'u19', 'u17', 'u15', 'u13'] as const;
export type AgeBand = (typeof AGE_BANDS)[number];

export const AGE_BAND_LABEL: Record<AgeBand, string> = { adult: 'Взрослые', u21: 'До 21', u19: 'До 19', u17: 'До 17', u15: 'До 15', u13: 'До 13' };

export const isAgeBand = (v: unknown): v is AgeBand => typeof v === 'string' && (AGE_BANDS as readonly string[]).includes(v);

/** Возрастная группа турнира по верхней границе возраста; без границы — взрослые. */
export function ageBandOf(ageMax: number | null | undefined): AgeBand {
  if (ageMax === null || ageMax === undefined) return 'adult';
  if (ageMax <= 13) return 'u13';
  if (ageMax <= 15) return 'u15';
  if (ageMax <= 17) return 'u17';
  if (ageMax <= 19) return 'u19';
  if (ageMax <= 21) return 'u21';
  return 'adult';
}

/** Категория вида соревнования (`tournament.category`: main · open · league) → категория сайта. */
const BY_KIND: Record<string, SiteCategory> = { main: 'main', open: 'open', league: 'league' };

/** Категория турнира: по виду соревнования, без вида — по названию. Правило по названию наше: чемпионаты, кубки, TOP-12 и
 *  первенства РК — главные старты (ТЗ §8.2), «открытый» — открытые, «лига» — Евразийская лига, остальное — другие. */
export function inferCategory(name: string, kindCategory = ''): SiteCategory {
  if (BY_KIND[kindCategory]) return BY_KIND[kindCategory];
  const n = name.toLowerCase();
  if (n.includes('лига')) return 'league';
  if (n.includes('открыт')) return 'open';
  if (/(топ|top)\s*[-–—]?\s*12|чемпионат|кубок|первенство|спартакиад/.test(n)) return 'main';
  return 'other';
}

export const divisionOf = (v: unknown): Division => (isDivision(v) ? v : 'main');

export const SITE_STATUSES = ['upcoming', 'live', 'finished'] as const;
export type SiteStatus = (typeof SITE_STATUSES)[number];
export const SITE_STATUS_LABEL: Record<SiteStatus, string> = { upcoming: 'Предстоящие', live: 'Идут', finished: 'Завершённые' };
export const isSiteStatus = (v: unknown): v is SiteStatus => typeof v === 'string' && (SITE_STATUSES as readonly string[]).includes(v);

/** Состояние по датам: закончился — завершён, начался — идёт, иначе предстоит. Без даты — предстоит. */
export function statusByDates(startsOn: string | null, endsOn: string | null, today: string): SiteStatus {
  if (!startsOn) return 'upcoming';
  const end = endsOn ?? startsOn;
  if (end < today) return 'finished';
  if (startsOn <= today) return 'live';
  return 'upcoming';
}

/** Состояние турнира платформы: «идёт» и «завершён» — как у турнира, остальное — по датам. */
export function platformStatus(status: string, startsOn: string | null, endsOn: string | null, today: string): SiteStatus {
  if (status === 'in_progress') return 'live';
  if (status === 'finished') return 'finished';
  const byDates = statusByDates(startsOn, endsOn, today);
  // «Открыт», но уже начался по датам — ещё не идёт, пока судья не начал: оставляем «предстоит».
  return byDates === 'live' ? 'upcoming' : byDates;
}

/** Категория события старого сайта — по названию: туры Лиги и открытого командного чемпионата РК (так Лига звалась в 2025 году) —
 *  Лига, старты «Республики Казахстан» и TOP-12 — главные, «открытый» — открытые; чужие чемпионаты и сборы — другие. */
export function eventCategory(title: string): SiteCategory {
  const n = title.toLowerCase();
  if (/евраз\S* лиг|открытого командного чемпионата республики казахстан/.test(n)) return 'league';
  if (/открыт/.test(n)) return 'open';
  if (/республики казахстан|(топ|top)\s*[-–—]?\s*12/.test(n) && /чемпионат|кубок|сильнейших|спортивные игры/.test(n)) return 'main';
  return 'other';
}

/** Одно и то же событие: названия совпали без знаков и регистра, а даты пересеклись. */
export const sameEvent = (a: Pick<CalendarItem, 'title' | 'startsOn' | 'endsOn'>, b: Pick<CalendarItem, 'title' | 'startsOn' | 'endsOn'>) => {
  const plain = (s: string) => s.toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, '');
  return !!a.startsOn && !!b.startsOn && plain(a.title) === plain(b.title) && a.startsOn <= (b.endsOn ?? b.startsOn) && b.startsOn <= (a.endsOn ?? a.startsOn);
};

/** Строка календаря сайта — опубликованный турнир платформы или событие старого сайта (без своей страницы). */
export type CalendarItem = {
  /** `t-<uuid>`, у события — `e-<uuid>`: от него UID в .ics — менять нельзя, иначе у подписавшихся события задвоятся. */
  key: string;
  id: string;
  title: string;
  startsOn: string | null;
  endsOn: string | null;
  /** Город и зал строкой. */
  place: string;
  region: string;
  category: SiteCategory;
  division: Division;
  status: SiteStatus;
  cancelled: boolean;
  /** `null` — возраст события неизвестен. */
  ageBand: AgeBand | null;
  /** Страница соревнования; у события старого сайта её нет. */
  href: string | null;
  description: string;
};

/** Отбор календаря и списка соревнований — из строки адреса. */
export type CalendarFilter = {
  from?: string;
  to?: string;
  category?: SiteCategory;
  division?: Division;
  age?: AgeBand;
  status?: SiteStatus;
  region?: string;
  q?: string;
  year?: number;
};

const isDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v + 'T00:00:00Z'));

/** Параметры адреса → отбор; чужие значения отбрасываются молча (адрес правят руками). */
export function filterFromParams(p: Record<string, string | string[] | undefined>): CalendarFilter {
  const one = (k: string) => {
    const v = p[k];
    return Array.isArray(v) ? v[0] : v;
  };
  const f: CalendarFilter = {};
  const from = one('from');
  const to = one('to');
  if (isDay(from)) f.from = from;
  if (isDay(to)) f.to = to;
  const category = one('category');
  if (isSiteCategory(category)) f.category = category;
  const division = one('division');
  if (isDivision(division)) f.division = division;
  const age = one('age');
  if (isAgeBand(age)) f.age = age;
  const status = one('status');
  if (isSiteStatus(status)) f.status = status;
  const region = (one('region') ?? '').trim();
  if (region) f.region = region.slice(0, 100);
  const q = (one('q') ?? '').trim();
  if (q) f.q = q.slice(0, 200);
  const year = Number(one('year'));
  if (Number.isInteger(year) && year >= 2000 && year <= 2100) f.year = year;
  return f;
}

/** Подходит ли строка под отбор. Даты — пересечение периода, а не только начало. */
export function matches(item: CalendarItem, f: CalendarFilter): boolean {
  if (f.category && item.category !== f.category) return false;
  if (f.division && item.division !== f.division) return false;
  if (f.age && item.ageBand !== f.age) return false;
  if (f.status && item.status !== f.status) return false;
  if (f.region && item.region !== f.region) return false;
  if (f.q && !item.title.toLowerCase().includes(f.q.toLowerCase())) return false;
  const start = item.startsOn;
  const end = item.endsOn ?? item.startsOn;
  if ((f.from || f.to || f.year) && !start) return false;
  if (f.from && end! < f.from) return false;
  if (f.to && start! > f.to) return false;
  if (f.year && !(start!.slice(0, 4) <= String(f.year) && end!.slice(0, 4) >= String(f.year))) return false;
  return true;
}
