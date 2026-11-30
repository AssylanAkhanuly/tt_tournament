/* Справочник документов судьи ✳ (30.11.2026; REFEREES.md, TZ.md §7.2) — категории (Таблица 2) и виды
   документов на S3 и S4 (Таблицы 3 и 4) Положения о рейтинге спортивных судей (утв. 02.02.2026, оригинал —
   docs/refs/polozhenie-reyting-sudey-2026-02-02.pdf, п. 6.2.2–6.2.4). Числа — из Положения, своих нет.

   Система только подсказывает баллы: решает председатель ГСК (TZ.md §7.2 «считает система, решает человек»).
   Строки Таблицы 3 со штрафом (непрохождение теста, несвоевременная аттестация) — не документы судьи: их
   начисляет аттестация, поэтому видов под них здесь нет. */

/** Квалификационные категории — Таблица 2, по возрастанию. «Blue badge» и «International Referee», «Gold
 *  badge» и «International Referee Advanced» в Положении — разные строки с одинаковым баллом. */
export const CATEGORIES = [
  { id: 'sport', label: 'Судья по спорту', points: 1 },
  { id: 'first', label: 'Судья первой категории', points: 2 },
  { id: 'national', label: 'Судья национальной категории', points: 4 },
  { id: 'national_high', label: 'Судья высшей национальной категории', points: 5 },
  { id: 'white_badge', label: 'Международная категория White badge', points: 8 },
  { id: 'blue_badge', label: 'Международная категория Blue badge', points: 11 },
  { id: 'international', label: 'International Referee', points: 11 },
  { id: 'gold_badge', label: 'Международная категория Gold badge', points: 14 },
  { id: 'international_advanced', label: 'International Referee Advanced', points: 14 },
] as const;
export type CategoryId = (typeof CATEGORIES)[number]['id'];

/** Слагаемое рейтинга, в которое идёт документ. */
export type Component = 'S2' | 'S3' | 'S4';

/** Группа на экране проверки (Э5.6): «Семинары» — S3, «Награды и коллегия» — S4; удостоверение — своё. */
export const KINDS = [
  { id: 'category', label: 'Удостоверение о категории', component: 'S2', points: null },
  { id: 'seminar_online', label: 'Онлайн-семинар', component: 'S3', points: 1 },
  { id: 'seminar_offline', label: 'Офлайн-семинар или курс Федерации', component: 'S3', points: 3 },
  { id: 'speaker_regional', label: 'Ведение семинара спикером, региональный уровень', component: 'S3', points: 3 },
  { id: 'speaker_national', label: 'Ведение семинара спикером, республиканский уровень', component: 'S3', points: 5 },
  { id: 'award', label: 'Награда: благодарственное письмо, грамота', component: 'S4', points: 1 },
  { id: 'gsk_member', label: 'Работа в составе ГСК РК не менее 6 месяцев', component: 'S4', points: 2 },
  { id: 'region_chair', label: 'Председатель судейской коллегии региона не менее 6 месяцев', component: 'S4', points: 2 },
] as const satisfies readonly { id: string; label: string; component: Component; points: number | null }[];
export type KindId = (typeof KINDS)[number]['id'];

/** Коэффициент за офлайн-семинар или курс за пределами региона постоянного учёта (к Таблице 3). */
export const OUTSIDE_REGION_COEFF = 1.5;

export const isCategory = (v: unknown): v is CategoryId => CATEGORIES.some((c) => c.id === v);
export const isKind = (v: unknown): v is KindId => KINDS.some((k) => k.id === v);
export const categoryOf = (id: string | null | undefined) => CATEGORIES.find((c) => c.id === id) ?? null;
export const kindOf = (id: string) => KINDS.find((k) => k.id === id)!;

/** Подсказка баллов по таблицам Положения. Удостоверение — балл S2 категории; коэффициент 1,5 — только у
 *  офлайн-семинара вне региона учёта (у остальных видов отметка ничего не меняет). */
export function suggestedPoints(doc: { kind: KindId; category?: string | null; outsideRegion?: boolean }): number | null {
  if (doc.kind === 'category') return categoryOf(doc.category)?.points ?? null;
  const base = kindOf(doc.kind).points ?? 0;
  return doc.kind === 'seminar_offline' && doc.outsideRegion ? base * OUTSIDE_REGION_COEFF : base;
}
