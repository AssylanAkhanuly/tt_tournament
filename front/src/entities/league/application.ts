/* Заявка команды и работа Оргкомитета ЕЛНТ — транспорт и модель ✳ (29.12.2026, LEAGUE.md «Заявка команды», «Роли Лиги»).
   Что можно смотрящему, говорит сервер (`can`, `LeagueAccess`): правил и матрицы ролей экран не повторяет. */

import { parse, post, request, type Division, type LeagueGender, type LeaguePerson, type LeagueTeam, type PaymentStatus, type Raw, type TeamStatus } from './api';

export type Level = 'view' | 'edit' | null;
export type LeagueSection = 'applications' | 'payments' | 'registry' | 'tours' | 'results' | 'transfers' | 'roles' | 'move' | 'personal';
export type LeagueAccess = { sections: Record<LeagueSection, Level>; seasons: { id: string; name: string; closed: boolean }[]; positions: { id: string; label: string }[]; countries: string[] };

/** Где команда: у своей — город, у зарубежной — и страна. */
export const HOME_COUNTRY = 'Казахстан';
export const placeOf = (t: { country: string; city: string }) => [t.city, t.country === HOME_COUNTRY ? '' : t.country].filter(Boolean).join(', ');

export const fetchLeagueAccess = () => request<LeagueAccess>('/api/league/access/');

export const PAYMENT_LABEL: Record<PaymentStatus | 'free', string> = { none: 'Нет чека', review: 'Чек на проверке', confirmed: 'Подтверждён', returned: 'Чек возвращён', free: 'Без взноса' };

/** «500 000 ₸». */
export const money = (v: string | number | null) => (v === null || v === '' ? '—' : Number(v).toLocaleString('ru-RU', { maximumFractionDigits: 2 }) + ' ₸');
export const dayOf = (v: string | null) => (v ? new Date(v).toLocaleDateString('ru-RU') : '');
/** Дата `ГГГГ-ММ-ДД` или один год. */
export const birthOf = (v: string | null) => (v ? v.split('-').reverse().join('.') : '');

// ── Карточка команды ────────────────────────────────────────────────────────

export type PlayerCheck = 'pending' | 'confirmed' | 'rejected';
export type TeamPlayer = LeaguePerson & { rank: string; birthDate: string | null; check: PlayerCheck; checkComment: string };
export type TeamCan = Record<'submit' | 'squadRemove' | 'remove' | 'details' | 'receipt' | 'coaches' | 'transfer' | 'checkSquad' | 'return' | 'checkPayment' | 'move', boolean>;
export type TeamTour = { id: string; number: number; city: string; startsOn: string | null; playerIds: string[]; canEdit: boolean };
export type TeamCard = LeagueTeam & {
  division: Division;
  country: string;
  city: string;
  submittedAt: string | null;
  /** Добавлять в заявку; убирать из неё — `can.squadRemove`. */
  canEdit: boolean;
  members: TeamPlayer[];
  officials: { id: string; name: string; position: string; positionLabel: string; phone: string }[];
  owner: { name: string; email: string | null; phone: string } | null;
  coaches: { id: string; name: string }[];
  /** Чужой взнос не показывается — `null`. */
  payment: { status: PaymentStatus; required: boolean; fee: string | null; amount: string | null; reason: string; receiptAt: string | null; by: string; at: string | null } | null;
  squadCheck: { ok: boolean; by: string; at: string | null };
  limits: { squadMin: number; squadMax: number; officialsMax: number; tourMin: number; tourMax: number };
  missing: string[];
  side: 'owner' | 'coach' | null;
  tours: TeamTour[];
  transfer: { to: string } | null;
  can: TeamCan;
};

function card(t: Raw): TeamCard {
  const can = (t.can as Raw) ?? {};
  const pay = t.payment as Raw | null | undefined;
  const check = (t.squad_check as Raw) ?? {};
  const limits = (t.limits as Raw) ?? {};
  return {
    ...parse.team(t),
    division: parse.division(t.division as Raw),
    country: String(t.country ?? HOME_COUNTRY),
    city: String(t.city ?? ''),
    submittedAt: (t.submitted_at as string | null) ?? null,
    canEdit: Boolean(t.can_edit),
    members: (t.members as Raw[]).map((p) => ({
      ...parse.person(p),
      rank: String(p.rank ?? ''),
      birthDate: (p.birth_date as string | null) ?? null,
      check: (p.check as PlayerCheck) ?? 'confirmed',
      checkComment: String(p.check_comment ?? ''),
    })),
    officials: ((t.officials as Raw[]) ?? []).map((o) => ({ id: String(o.id), name: String(o.name), position: String(o.position), positionLabel: String(o.position_label), phone: String(o.phone ?? '') })),
    owner: (t.owner as TeamCard['owner']) ?? null,
    coaches: (t.coaches as TeamCard['coaches']) ?? [],
    payment: pay
      ? {
          status: pay.status as PaymentStatus,
          required: Boolean(pay.required),
          fee: (pay.fee as string | null) ?? null,
          amount: (pay.amount as string | null) ?? null,
          reason: String(pay.reason ?? ''),
          receiptAt: (pay.receipt_at as string | null) ?? null,
          by: String(pay.by ?? ''),
          at: (pay.at as string | null) ?? null,
        }
      : null,
    squadCheck: { ok: Boolean(check.ok), by: String(check.by ?? ''), at: (check.at as string | null) ?? null },
    limits: { squadMin: Number(limits.squad_min ?? 3), squadMax: Number(limits.squad_max ?? 10), officialsMax: Number(limits.officials_max ?? 4), tourMin: Number(limits.tour_min ?? 3), tourMax: Number(limits.tour_max ?? 5) },
    missing: (t.missing as string[]) ?? [],
    side: (t.side as TeamCard['side']) ?? null,
    tours: ((t.tours as Raw[]) ?? []).map((v) => ({ id: String(v.id), number: Number(v.number), city: String(v.city ?? ''), startsOn: (v.starts_on as string | null) ?? null, playerIds: v.player_ids as string[], canEdit: Boolean(v.can_edit) })),
    transfer: (t.transfer as TeamCard['transfer']) ?? null,
    can: {
      submit: Boolean(can.submit),
      remove: Boolean(can.remove),
      details: Boolean(can.details),
      receipt: Boolean(can.receipt),
      squadRemove: Boolean(can.squad_remove),
      coaches: Boolean(can.coaches),
      transfer: Boolean(can.transfer),
      checkSquad: Boolean(can.check_squad),
      return: Boolean(can.return),
      checkPayment: Boolean(can.check_payment),
      move: Boolean(can.move),
    },
  };
}

const at = (id: string, rest = '') => `/api/league/teams/${id}/${rest}`;
const send = <T>(url: string, method: string, data?: unknown) => request<T>(url, { method, ...(data === undefined ? {} : { body: JSON.stringify(data) }) });

export const fetchTeamCard = async (id: string) => card(await request<Raw>(at(id)));
export const editTeam = (id: string, d: { name: string; country: string; city: string; divisionId: string }) => send(at(id), 'PATCH', { name: d.name, country: d.country, city: d.city, division_id: d.divisionId });
export const deleteTeam = (id: string) => send(at(id), 'DELETE');
export const submitTeam = (id: string) => post(at(id, 'submit/'), {});
export const decidePayment = (id: string, d: { decision: 'accept' | 'reject'; amount?: string; comment?: string }) => post(at(id, 'payment/'), d);
export const moveTeam = (id: string, divisionId: string) => post(at(id, 'move/'), { division_id: divisionId });
export const addOfficial = (id: string, d: { name: string; position: string; phone: string }) => post(at(id, 'officials/'), d);
export const removeOfficial = (id: string, official: string) => send(at(id, `officials/${official}/`), 'DELETE');
export const addNewPlayer = (id: string, d: { name: string; birthDate: string; region: string; rank: string }) => post(at(id, 'players/'), { name: d.name, birth_date: d.birthDate, region: d.region, rank: d.rank });
export const addCoach = (id: string, contact: string) => post(at(id, 'coaches/'), { contact });
export const removeCoach = (id: string, userId: string) => send(at(id, `coaches/${userId}/`), 'DELETE');
export const askTransfer = (id: string, contact: string) => post(at(id, 'transfer/'), { contact });
export const setTourSquad = (id: string, tourId: string, playerIds: string[]) => send(at(id, `tours/${tourId}/`), 'PUT', { player_ids: playerIds });
export const teamReceiptUrl = (id: string) => at(id, 'receipt/');

/** Чек — формой: тип тела с границей ставит браузер. */
export async function uploadTeamReceipt(id: string, file: File) {
  const body = new FormData();
  body.set('file', file);
  const res = await fetch(at(id, 'receipt/'), { method: 'POST', credentials: 'include', body });
  if (!res.ok) throw new Error(String(((await res.json().catch(() => ({}))) as Raw).detail ?? 'Чек не загрузился'));
}

export const setDivisionFee = (divisionId: string, fee: string) => send(`/api/league/divisions/${divisionId}/`, 'PATCH', { fee });

// ── Заявки сезона ───────────────────────────────────────────────────────────

export type Application = {
  id: string;
  name: string;
  country: string;
  city: string;
  club: string;
  owner: string;
  divisionId: string;
  division: string;
  gender: LeagueGender;
  status: TeamStatus;
  squadOk: boolean;
  members: number;
  /** Новых игроков без подтверждения реестра. */
  unchecked: number;
  submittedAt: string | null;
  payment: { status: PaymentStatus | 'free'; fee: string | null; amount: string | null; at: string | null } | null;
};

export const fetchApplications = async (season: string): Promise<Application[]> =>
  (await request<Raw[]>('/api/league/applications/?season=' + season)).map((a) => ({
    id: String(a.id),
    name: String(a.name),
    country: String(a.country ?? HOME_COUNTRY),
    city: String(a.city ?? ''),
    club: String(a.club ?? ''),
    owner: String(a.owner ?? ''),
    divisionId: String(a.division_id),
    division: String(a.division),
    gender: a.gender as LeagueGender,
    status: a.status as TeamStatus,
    squadOk: Boolean(a.squad_ok),
    members: Number(a.members),
    unchecked: Number(a.unchecked),
    submittedAt: (a.submitted_at as string | null) ?? null,
    payment: (a.payment as Application['payment']) ?? null,
  }));
export const applicationsFileUrl = (season: string) => '/api/league/applications/export/?season=' + season;

// ── Реестр, передачи, роли ───────────────────────────────────────

export type RegistryMatch = { id: string; name: string; birth_date: string | null; region: string };
export type RegistryPlayer = { id: string; name: string; birth_date: string | null; region: string; rank: string; status: PlayerCheck; comment: string; team: string; division: string; similar: RegistryMatch[] };
export const CHECK_LABEL: Record<PlayerCheck, string> = { pending: 'На проверке', confirmed: 'Подтверждён', rejected: 'Отклонён' };
export const fetchRegistry = () => request<RegistryPlayer[]>('/api/league/players/');
export const searchRegistry = (q: string) => request<RegistryMatch[]>('/api/league/players/search/?q=' + encodeURIComponent(q));
export const decidePlayer = (id: string, d: { decision: 'confirm' } | { decision: 'reject'; comment: string } | { decision: 'replace'; with: string }) => post(`/api/league/players/${id}/decide/`, d);

export type TransferStatus = 'pending' | 'approved' | 'declined';
export const TRANSFER_STATUS: Record<TransferStatus, string> = { pending: 'Ждёт решения', approved: 'Передана', declined: 'Отказано' };
export type Transfer = { id: string; team: string; division: string; season: string; from: string; to: string; status: TransferStatus; comment: string; created_at: string; decided_by: string };
export const fetchTransfers = () => request<Transfer[]>('/api/league/transfers/');
export const decideTransfer = (id: string, decision: 'approve' | 'decline', comment = '') => post(`/api/league/transfers/${id}/decide/`, { decision, comment });

export type LeagueRole = { id: string; user_id: string; name: string; email: string | null; kind: string; label: string; scope: string };
export type LeagueRoles = { rows: LeagueRole[]; kinds: { id: string; label: string; scoped: boolean }[]; divisions: { id: string; label: string }[] };
export const fetchLeagueRoles = () => request<LeagueRoles>('/api/league/roles/');
export const giveLeagueRole = (d: { contact: string; kind: string; divisionId: string }) => post('/api/league/roles/', { contact: d.contact, kind: d.kind, division_id: d.divisionId });
export const takeLeagueRole = (id: string) => send(`/api/league/roles/${id}/`, 'DELETE');
