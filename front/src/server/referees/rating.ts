/* Рейтинг спортивных судей ✳ (07.12.2026; TZ.md §7.2, REFEREES.md «Рейтинг судей»; тесты — `rating.test.ts`, по
   TDD). Чистый расчёт: на входе — что судья сделал (наряды в завершённых турнирах, действующая категория, принятые
   документы), на выходе — S1…S4, R, зачёт и журнал начислений «за что сколько». Данные из базы собирает
   `ratingData.ts`; здесь базы нет, чтобы правило проверялось без неё.

   По Положению (утв. Исполкомом ФНТ РК 02.02.2026, оригинал — docs/refs/polozhenie-reyting-sudey-2026-02-02.pdf):
   - R = S1 + S2 + S3 + S4 за календарный год (п. 2.1, 4.3, 6.3); S1, S3, S4 с нового года начинаются заново, S2 —
     балл действующей категории — остаётся (TZ §7.2 «Рейтинг живой», подтверждено федерацией);
   - S1 — Таблица 1: региональные 1, республиканские 3; ×1,5 — главный судья, заместитель, секретарь; ×1,5 —
     республиканские соревнования для судьи, командированного из другого региона (п. 6.2.1);
   - зачёт — S1 и S2 обязательны, баллы не менее чем в трёх категориях из четырёх (п. 6.3.1);
   - место — по R, при равенстве по S1, затем S2, S3, S4; при полном равенстве — одно место (п. 6.4).

   Наше, подлежит утверждению (QUESTIONS 17.6):
   - уровни турнира в системе — коэффициент C рейтинга игроков, а не статусы Таблицы 1: «Чемпионат и кубок РК» и
     «Республиканские» считаем республиканскими, «Областные и городские» и «Любительские» — региональными;
     международных уровней в системе нет, их 5 и 7 баллов автоматически не начисляются;
   - оба коэффициента 1,5 перемножаются (главный судья, командированный на республиканские, — ×2,25): в Положении
     это два независимых условия, о сложении или выборе одного не сказано;
   - «Минимальный учитываемый балл — 1» читаем как порог: категория набрана, если в ней не меньше 1 балла;
   - командировка — регион учёта судьи (роль «Судья») не совпадает с регионом турнира; нет одного из двух — нет и
     коэффициента. */

export type RatingAssignment = {
  tournamentId: string;
  name: string;
  /** Уровень турнира: `top`, `republic`, `region`, `amateur`. */
  level: string;
  region: string;
  /** Должность в наряде: `chief_referee`, `deputy_chief_referee`, `chief_secretary`, `referee`. */
  position: string;
  /** Когда турнир завершён — по этой дате балл идёт в год. */
  finishedAt: string;
};

export type RatingDocument = { documentId: string; component: 'S3' | 'S4'; title: string; points: number; date: string };

export type RatingInput = {
  /** Регион учёта судьи. */
  region: string;
  /** Действующая категория — последнее принятое удостоверение; нет — S2 = 0. */
  category: { label: string; points: number; since: string | null } | null;
  assignments: RatingAssignment[];
  documents: RatingDocument[];
  /** Начисления без документа ✳ (08.12.2026): штрафы аттестации в S3 (Таблица 3) — из `attestation/rules.ts`. */
  extra?: { component: 'S3' | 'S4'; title: string; basis: string; points: number; date: string }[];
};

export type RatingComponent = 'S1' | 'S2' | 'S3' | 'S4';

/** Строка журнала начислений: слагаемое, за что, как посчитано, сколько, откуда. */
export type RatingLine = {
  component: RatingComponent;
  date: string | null;
  title: string;
  basis: string;
  points: number;
  source: { tournamentId: string } | { documentId: string } | null;
};

export type RatingResult = { s1: number; s2: number; s3: number; s4: number; total: number; counted: boolean; lines: RatingLine[] };

/** Коэффициент п. 6.2.1. */
export const LEAD_COEFF = 1.5;
export const AWAY_COEFF = 1.5;

/** Должности, балл за которые — с коэффициентом 1,5 (п. 6.2.1, первая сноска). */
const LEAD: Record<string, string> = {
  chief_referee: 'главный судья',
  deputy_chief_referee: 'заместитель главного судьи',
  chief_secretary: 'главный секретарь',
};

/** Статус соревнования по Таблице 1 из уровня турнира в системе (соответствие наше — см. шапку). */
const STATUS: Record<string, { label: string; points: number; republican: boolean }> = {
  top: { label: 'Республиканские', points: 3, republican: true },
  republic: { label: 'Республиканские', points: 3, republican: true },
  region: { label: 'Региональные', points: 1, republican: false },
  amateur: { label: 'Региональные', points: 1, republican: false },
};

/** Минимальный учитываемый балл категории (п. 6.2.1–6.2.4) — порог «категория набрана» (наше прочтение). */
const MIN_POINTS = 1;

const round2 = (x: number) => Math.round(x * 100) / 100;
const coeff = (x: number) => String(x).replace('.', ',');

/** Балл S1 за один турнир и как он посчитан. */
export function tournamentPoints(a: { level: string; position: string; refereeRegion: string; tournamentRegion: string }): { points: number; basis: string } {
  const status = STATUS[a.level] ?? STATUS.region;
  let points = status.points;
  const basis = [status.label];
  if (LEAD[a.position]) {
    points *= LEAD_COEFF;
    basis.push(`${LEAD[a.position]} ×${coeff(LEAD_COEFF)}`);
  }
  const away = status.republican && !!a.refereeRegion && !!a.tournamentRegion && a.refereeRegion.trim().toLowerCase() !== a.tournamentRegion.trim().toLowerCase();
  if (away) {
    points *= AWAY_COEFF;
    basis.push(`из другого региона ×${coeff(AWAY_COEFF)}`);
  }
  return { points: round2(points), basis: basis.join(' · ') };
}

const yearOf = (iso: string) => Number(iso.slice(0, 4));

/** Рейтинг судьи за год: слагаемые, R, зачёт и журнал (новые начисления сверху, категория — последней). */
export function refereeRating(input: RatingInput, year: number): RatingResult {
  const lines: RatingLine[] = [];
  for (const a of input.assignments) {
    if (yearOf(a.finishedAt) !== year) continue;
    const p = tournamentPoints({ level: a.level, position: a.position, refereeRegion: input.region, tournamentRegion: a.region });
    lines.push({ component: 'S1', date: a.finishedAt.slice(0, 10), title: a.name, basis: p.basis, points: p.points, source: { tournamentId: a.tournamentId } });
  }
  for (const d of input.documents) {
    if (yearOf(d.date) !== year) continue;
    lines.push({ component: d.component, date: d.date.slice(0, 10), title: d.title, basis: 'Документ принят', points: d.points, source: { documentId: d.documentId } });
  }
  for (const e of input.extra ?? []) {
    if (yearOf(e.date) !== year) continue;
    lines.push({ component: e.component, date: e.date.slice(0, 10), title: e.title, basis: e.basis, points: e.points, source: null });
  }
  lines.sort((p, q) => (q.date ?? '').localeCompare(p.date ?? ''));
  if (input.category) {
    lines.push({ component: 'S2', date: input.category.since?.slice(0, 10) ?? null, title: input.category.label, basis: 'Действующая категория', points: input.category.points, source: null });
  }
  const sum = (c: RatingComponent) => round2(lines.filter((l) => l.component === c).reduce((s, l) => s + l.points, 0));
  const [s1, s2, s3, s4] = (['S1', 'S2', 'S3', 'S4'] as const).map(sum);
  const earned = [s1, s2, s3, s4].filter((s) => s >= MIN_POINTS).length;
  return { s1, s2, s3, s4, total: round2(s1 + s2 + s3 + s4), counted: s1 >= MIN_POINTS && s2 >= MIN_POINTS && earned >= 3, lines };
}

type Rankable = { s1: number; s2: number; s3: number; s4: number; total: number; counted: boolean };

/** Места по п. 6.4: в зачёте — по R, затем S1, S2, S3, S4; полное равенство — одно место (следующее — через
    занятые, как в спорте: 1, 2, 2, 4). Не в зачёте — без места, ниже всех, по R. */
export function rankReferees<T extends Rankable>(rows: T[]): (T & { place: number | null })[] {
  const keys = (r: Rankable) => [r.total, r.s1, r.s2, r.s3, r.s4];
  const cmp = (a: Rankable, b: Rankable) => {
    const [ka, kb] = [keys(a), keys(b)];
    for (let i = 0; i < ka.length; i++) if (ka[i] !== kb[i]) return kb[i] - ka[i];
    return 0;
  };
  const inCount = rows.filter((r) => r.counted).sort(cmp);
  const out: (T & { place: number | null })[] = [];
  inCount.forEach((r, i) => {
    const prev = out[i - 1];
    out.push({ ...r, place: prev && cmp(prev, r) === 0 ? prev.place : i + 1 });
  });
  for (const r of rows.filter((x) => !x.counted).sort(cmp)) out.push({ ...r, place: null });
  return out;
}
