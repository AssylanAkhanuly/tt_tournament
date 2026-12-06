/* УМО — динамика углублённого медицинского осмотра ✳ (22.11.2026,
   NATIONAL.md «Медкарта: УМО»). Транспорт: каталог, расчёты и статусы
   приходят с сервера (`national/umo.py`), экран их только рисует. Только
   врачу сборной. */

import { request, send } from './api';

type Raw = Record<string, unknown>;

export type UmoStatus = 'low' | 'high' | 'ok' | null;
export type UmoValue = number | string | null;

export type UmoParam = {
  code: string;
  name: string;
  unit: string;
  kind: 'num' | 'text';
  key: boolean;
  calc: boolean;
  refMin: number | null;
  refMax: number | null;
  reflects: string;
  signal: string;
  values: UmoValue[];
  statuses: UmoStatus[];
  last: UmoValue;
  deltaBasePct: number | null;
  deltaPrev: number | null;
  status: UmoStatus;
};

export type UmoBlock = {
  code: string;
  n: number;
  title: string;
  about: string;
  impact: string;
  control: boolean;
  params: UmoParam[];
  summary: { numeric: number; low: number; high: number };
};

export type UmoExam = {
  id: string;
  date: string;
  heightCm: number | null;
  stage: string;
  loadNote: string;
  illnesses: string;
  conditions: string;
  supplements: string;
  note: string;
  createdBy: string;
  values: Record<string, string>;
  /** Карта состояния осмотра (UMO6); нет — `null`. Спортсмену не приходит. */
  card: UmoCard | null;
};

/* Карта состояния (UMO6) ✳ 04.12.2026 — что ввёл врач и что из этого посчитал сервер. */
export type UmoCardBlock = { score: number | null; status: string; note: string };
export type UmoCardZone = { level: string; note: string };
export type UmoPlanRow = { what: string; when: string; done: boolean };
export type UmoCardData = {
  blocks: Record<string, UmoCardBlock>;
  support: { history: string; pain: string; posture: string; zones: Record<string, UmoCardZone> };
  main: string;
  watch: string;
  actions: string;
  plan: UmoPlanRow[];
  /** Допуск до и ограничение нагрузки со сроком (ГГГГ-ММ-ДД; нет — `null`). */
  clearanceUntil: string | null;
  loadLimit: string;
  limitUntil: string | null;
};
export type UmoCard = UmoCardData & {
  total: number | null;
  losses: { code: string; points: number }[];
  counts: { ok: number; watch: number; act: number };
  fine: string[];
};

export type Umo = { sex: '' | 'm' | 'f'; canEdit: boolean; nextPlanned: string | null; exams: UmoExam[]; blocks: UmoBlock[] };

export type UmoContext = Pick<UmoExam, 'date' | 'stage' | 'loadNote' | 'illnesses' | 'conditions' | 'supplements' | 'note'> & { heightCm: string };

const param = (p: Raw): UmoParam => ({
  code: String(p.code),
  name: String(p.name),
  unit: String(p.unit ?? ''),
  kind: p.kind === 'text' ? 'text' : 'num',
  key: Boolean(p.key),
  calc: Boolean(p.calc),
  refMin: (p.ref_min as number | null) ?? null,
  refMax: (p.ref_max as number | null) ?? null,
  reflects: String(p.reflects ?? ''),
  signal: String(p.signal ?? ''),
  values: (p.values as UmoValue[]) ?? [],
  statuses: (p.statuses as UmoStatus[]) ?? [],
  last: (p.last as UmoValue) ?? null,
  deltaBasePct: (p.delta_base_pct as number | null) ?? null,
  deltaPrev: (p.delta_prev as number | null) ?? null,
  status: (p.status as UmoStatus) ?? null,
});

const umo = (d: Raw): Umo => ({
  sex: (d.sex as Umo['sex']) ?? '',
  canEdit: Boolean(d.can_edit),
  nextPlanned: (d.next_planned as string | null) ?? null,
  exams: ((d.exams as Raw[]) ?? []).map((e) => ({
    id: String(e.id),
    date: String(e.date),
    heightCm: (e.height_cm as number | null) ?? null,
    stage: String(e.stage ?? ''),
    loadNote: String(e.load_note ?? ''),
    illnesses: String(e.illnesses ?? ''),
    conditions: String(e.conditions ?? ''),
    supplements: String(e.supplements ?? ''),
    note: String(e.note ?? ''),
    createdBy: String(e.created_by ?? ''),
    values: (e.values as Record<string, string>) ?? {},
    card: (e.card as UmoCard | null) ?? null,
  })),
  blocks: ((d.blocks as Raw[]) ?? []).map((b) => ({
    code: String(b.code),
    n: Number(b.n),
    title: String(b.title),
    about: String(b.about ?? ''),
    impact: String(b.impact ?? ''),
    control: Boolean(b.control),
    params: ((b.params as Raw[]) ?? []).map(param),
    summary: b.summary as UmoBlock['summary'],
  })),
});

const context = (c: Partial<UmoContext>) => ({
  ...(c.date !== undefined ? { date: c.date } : {}),
  ...(c.heightCm !== undefined ? { height_cm: c.heightCm } : {}),
  ...(c.stage !== undefined ? { stage: c.stage } : {}),
  ...(c.loadNote !== undefined ? { load_note: c.loadNote } : {}),
  ...(c.illnesses !== undefined ? { illnesses: c.illnesses } : {}),
  ...(c.conditions !== undefined ? { conditions: c.conditions } : {}),
  ...(c.supplements !== undefined ? { supplements: c.supplements } : {}),
  ...(c.note !== undefined ? { note: c.note } : {}),
});

export const fetchUmo = async (memberId: string) => umo(await request<Raw>(`/api/national/members/${memberId}/umo/`));
export const addUmoExam = async (memberId: string, c: UmoContext) => umo(await send<Raw>('POST', `/api/national/members/${memberId}/umo/`, context(c)));
export const updateUmoExam = async (examId: string, c: Partial<UmoContext>, values?: Record<string, string>) =>
  umo(await send<Raw>('PATCH', `/api/national/umo/${examId}/`, { ...context(c), ...(values ? { values } : {}) }));
export const deleteUmoExam = async (examId: string) => umo(await send<Raw>('DELETE', `/api/national/umo/${examId}/`));

/** Сохранить карту состояния осмотра целиком (только врач). Балл уходит строкой — запятая разбирается на сервере. */
export const saveUmoCard = async (examId: string, card: unknown) => umo(await send<Raw>('PUT', `/api/national/umo/${examId}/card/`, card as Raw));

/** PDF-карта UMO6 → черновик карты ✳ (06.12.2026). Ничего не сохраняет — черновик заполняет форму врача. */
export type ParsedUmoCard = Pick<UmoCardData, 'support' | 'main' | 'watch' | 'actions' | 'plan'> & { blocks: Record<string, { score: string; status: string }> };
export async function parseUmoCardPdf(examId: string, file: File): Promise<{ card: ParsedUmoCard; date: string | null }> {
  const form = new FormData();
  form.set('file', file);
  return send<{ card: ParsedUmoCard; date: string | null }>('POST', `/api/national/umo/${examId}/card/parse/`, form);
}
