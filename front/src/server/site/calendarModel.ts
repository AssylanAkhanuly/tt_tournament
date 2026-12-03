/* Календарь сайта — чистая модель ✳ (03.12.2026, «ТЗ новый сайт» — «Раздел соревнования», «Раздел Календарь»;
   SITE.md «Соревнования, календарь, результаты, сборные»). Без базы и без `server-only`: этими же подписями и
   правилами пользуются и сервер (`calendar.ts`), и страницы сайта, и кабинет администратора.

   - **Категории сайта** — список ТЗ сайта (Чемпионат РК, Кубок РК, TOP-12, молодёжные, международные, УТС) и
     «Другие». У турнира платформы своей такой категории нет (TZ.md §4.1 — три вида), поэтому она хранится
     отдельно (`site_tournament_category`), а без записи выводится из названия и возраста (`inferCategory`) —
     правило наше, администратор его перебивает.
   - **Возрастные группы фильтра** — по верхней границе возраста турнира. Границы наши (ТЗ сайта говорит только
     «по возрастным группам»): до 13, до 15 (кадеты), до 19 (юниоры), до 21 (молодёжь), без верхней границы —
     взрослые. Значение подлежит утверждению федерацией.
   - **Состояние** — «Предстоит», «Идёт», «Завершён»; отменённый — отдельной отметкой поверх состояния по датам. */

export const SITE_CATEGORIES = ['championship', 'cup', 'top12', 'youth', 'international', 'camp', 'other'] as const;
export type SiteCategory = (typeof SITE_CATEGORIES)[number];

export const SITE_CATEGORY_LABEL: Record<SiteCategory, string> = {
  championship: 'Чемпионат РК',
  cup: 'Кубок РК',
  top12: 'TOP-12',
  youth: 'Молодёжные',
  international: 'Международные',
  camp: 'УТС',
  other: 'Другие',
};

export const isSiteCategory = (v: unknown): v is SiteCategory => typeof v === 'string' && (SITE_CATEGORIES as readonly string[]).includes(v);

export const AGE_BANDS = ['adult', 'u21', 'u19', 'u15', 'u13'] as const;
export type AgeBand = (typeof AGE_BANDS)[number];

export const AGE_BAND_LABEL: Record<AgeBand, string> = { adult: 'Взрослые', u21: 'До 21', u19: 'До 19', u15: 'До 15', u13: 'До 13' };

export const isAgeBand = (v: unknown): v is AgeBand => typeof v === 'string' && (AGE_BANDS as readonly string[]).includes(v);

/** Возрастная группа турнира по верхней границе возраста; без границы — взрослые. */
export function ageBandOf(ageMax: number | null | undefined): AgeBand {
  if (ageMax === null || ageMax === undefined) return 'adult';
  if (ageMax <= 13) return 'u13';
  if (ageMax <= 15) return 'u15';
  if (ageMax <= 19) return 'u19';
  if (ageMax <= 21) return 'u21';
  return 'adult';
}

/** Категория турнира платформы без записи администратора — по названию, затем по возрасту. Правило наше. */
export function inferCategory(name: string, ageMax: number | null | undefined): SiteCategory {
  const n = name.toLowerCase();
  if (/(топ|top)\s*[-–—]?\s*12/.test(n)) return 'top12';
  if (n.includes('чемпионат')) return 'championship';
  if (n.includes('кубок')) return 'cup';
  if (/\bутс\b|сбор/.test(n)) return 'camp';
  if (n.includes('международн')) return 'international';
  if (ageMax !== null && ageMax !== undefined && ageMax <= 21) return 'youth';
  return 'other';
}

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

/** Строка календаря сайта: турнир платформы или событие вне платформы (`site_event`). */
export type CalendarItem = {
  /** `t-<uuid>` — турнир платформы, `e-<uuid>` — событие сайта. */
  key: string;
  source: 'platform' | 'event';
  id: string;
  title: string;
  startsOn: string | null;
  endsOn: string | null;
  /** Город и зал или место события строкой. */
  place: string;
  region: string;
  category: SiteCategory;
  status: SiteStatus;
  cancelled: boolean;
  /** Только у турнира платформы: у события возраста нет. */
  ageBand: AgeBand | null;
  /** Своя страница — у турнира платформы; у события — внешняя ссылка, если есть. */
  href: string | null;
  url: string;
  description: string;
};

/** Отбор календаря и списка соревнований — из строки адреса. */
export type CalendarFilter = {
  from?: string;
  to?: string;
  category?: SiteCategory;
  age?: AgeBand;
  status?: SiteStatus;
  region?: string;
  q?: string;
  year?: number;
  /** Только турниры платформы (архив результатов). */
  platformOnly?: boolean;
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
  if (f.platformOnly && item.source !== 'platform') return false;
  if (f.category && item.category !== f.category) return false;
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
