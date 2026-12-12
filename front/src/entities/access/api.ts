/* Пользователи и роли, приглашения, журнал действий ✳ (30.11.2026, ACCESS.md) — транспорт и модель.
   Единственное место, где фронт ходит в `/api/auth/admin/`, `/api/auth/invitations/`,
   `/api/auth/signup/` и `/api/audit/`. Права проверяет сервер; экран только показывает. */

export type UserRole = {
  id: string;
  kind: string;
  label: string;
  scope: string;
  scopeId: string | null;
  /** Регион, группа сборной, клуб или турнир; у роли на всю систему — пусто. */
  scopeLabel: string;
  grantedBy: string | null;
  grantedAt: string;
};

export type AdminUser = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  isActive: boolean;
  isStaff: boolean;
  createdAt: string;
  lastLogin: string | null;
  /** Фото ✳ (09.12.2026). */
  avatar: string | null;
  roles: UserRole[];
};

export type UsersPage = { count: number; results: AdminUser[] };

/** Вид области роли — какой выбор нужен в окне выдачи. */
export type ScopeKind = 'system' | 'region' | 'age_group' | 'club';
export type GrantableRole = { kind: string; label: string; scope: ScopeKind };

export type AccessOptions = {
  roles: GrantableRole[];
  regions: string[];
  ageGroups: { id: string; label: string }[];
  clubs: { id: string; name: string }[];
};

/** Роль с областью — то, что уходит на сервер при выдаче и приглашении. */
export type RoleChoice = { kind: string; region: string; ageGroup: string; clubId: string };

export type InvitationState = 'pending' | 'expired' | 'accepted' | 'declined' | 'revoked';

export type Invitation = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  birthYear: number | null;
  kind: string;
  roleLabel: string;
  roleTitle: string;
  state: InvitationState;
  stateLabel: string;
  createdBy: string | null;
  createdAt: string;
  expiresAt: string;
  acceptedBy: { id: string; name: string } | null;
};

/** Выпущенное приглашение: путь ссылки виден один раз; `existing` — учётка с теми же контактами. */
export type IssuedInvitation = Invitation & { path: string; existing: { id: string; name: string } | null };

/** Что видит приглашённый по ссылке. */
export type InvitationCard = {
  name: string;
  email: string | null;
  phone: string | null;
  roleTitle: string;
  invitedBy: string | null;
  state: InvitationState;
  expiresAt: string;
};

export type AuditChange = { label: string; before: string | null; after: string | null };

export type AuditEntry = {
  id: number;
  at: string;
  actor: { id: string | null; name: string; roleLabel: string };
  action: string;
  actionLabel: string;
  category: string;
  object: { type: string; id: string; label: string } | null;
  subjectId: string | null;
  details: AuditChange[];
};

export type AuditPage = { count: number; results: AuditEntry[] };

/** Ошибка ответа: общий текст и тексты по полям (`{поле: ["…"]}`). */
export class AccessError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly fields: Record<string, string> = {},
  ) {
    super(message);
    this.name = 'AccessError';
  }
}

type Raw = Record<string, unknown>;

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      credentials: 'include',
      headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
      ...init,
    });
  } catch {
    throw new AccessError('Сервер недоступен', 0);
  }
  if (res.status === 204) return undefined as T;
  const body = (await res.json().catch(() => ({}))) as Raw;
  if (!res.ok) {
    const fields: Record<string, string> = {};
    for (const [k, v] of Object.entries(body)) if (Array.isArray(v) && typeof v[0] === 'string') fields[k] = v[0];
    const detail = typeof body.detail === 'string' ? body.detail : Object.values(fields)[0];
    throw new AccessError(detail ?? 'Ошибка (' + res.status + ')', res.status, fields);
  }
  return body as T;
}

const send = <T>(url: string, method: string, data?: unknown) =>
  request<T>(url, { method, body: data === undefined ? undefined : JSON.stringify(data) });

const role = (r: Raw): UserRole => ({
  id: String(r.id),
  kind: String(r.kind),
  label: String(r.label),
  scope: String(r.scope),
  scopeId: (r.scope_id as string | null) ?? null,
  scopeLabel: String(r.scope_label ?? ''),
  grantedBy: (r.granted_by as string | null) ?? null,
  grantedAt: String(r.granted_at),
});

const user = (u: Raw): AdminUser => ({
  id: String(u.id),
  name: String(u.name),
  email: (u.email as string | null) ?? null,
  phone: (u.phone as string | null) ?? null,
  isActive: Boolean(u.is_active),
  isStaff: Boolean(u.is_staff),
  createdAt: String(u.created_at),
  lastLogin: (u.last_login as string | null) ?? null,
  avatar: (u.avatar as string | null) ?? null,
  roles: ((u.roles as Raw[]) ?? []).map(role),
});

export type UsersQuery = { q?: string; role?: string; status?: 'active' | 'inactive'; page: number; pageSize: number };

export async function fetchUsers(query: UsersQuery): Promise<UsersPage> {
  const p = new URLSearchParams({ page: String(query.page), page_size: String(query.pageSize) });
  if (query.q) p.set('q', query.q);
  if (query.role) p.set('role', query.role);
  if (query.status) p.set('status', query.status);
  const body = await request<{ count: number; results: Raw[] }>('/api/auth/admin/users/?' + p);
  return { count: body.count, results: body.results.map(user) };
}

export const fetchUser = async (id: string) => user(await request<Raw>(`/api/auth/admin/users/${id}/`));

export const setActive = async (id: string, active: boolean) =>
  user(await send<Raw>(`/api/auth/admin/users/${id}/`, 'PATCH', { is_active: active }));

const choiceBody = (c: RoleChoice) => ({ kind: c.kind, region: c.region, age_group: c.ageGroup, club_id: c.clubId });

export const grantRole = async (userId: string, c: RoleChoice) =>
  user(await send<Raw>(`/api/auth/admin/users/${userId}/roles/`, 'POST', choiceBody(c)));

export const revokeRole = (userId: string, roleId: string) => send<void>(`/api/auth/admin/users/${userId}/roles/${roleId}/`, 'DELETE');

export async function fetchAccessOptions(): Promise<AccessOptions> {
  const o = await request<Raw>('/api/auth/admin/options/');
  return {
    roles: o.roles as GrantableRole[],
    regions: o.regions as string[],
    ageGroups: o.age_groups as { id: string; label: string }[],
    clubs: o.clubs as { id: string; name: string }[],
  };
}

const invitation = (r: Raw): Invitation => ({
  id: String(r.id),
  name: String(r.name),
  email: (r.email as string | null) ?? null,
  phone: (r.phone as string | null) ?? null,
  birthYear: (r.birth_year as number | null) ?? null,
  kind: String(r.kind),
  roleLabel: String(r.role_label),
  roleTitle: String(r.role_title),
  state: r.state as InvitationState,
  stateLabel: String(r.state_label),
  createdBy: (r.created_by as string | null) ?? null,
  createdAt: String(r.created_at),
  expiresAt: String(r.expires_at),
  acceptedBy: (r.accepted_by as { id: string; name: string } | null) ?? null,
});

export const fetchInvitations = async () => (await request<Raw[]>('/api/auth/admin/invitations/')).map(invitation);

export type InvitationDraft = RoleChoice & { name: string; email: string; phone: string; birthYear: string };

export async function createInvitation(d: InvitationDraft): Promise<IssuedInvitation> {
  const r = await send<Raw>('/api/auth/admin/invitations/', 'POST', {
    ...choiceBody(d),
    name: d.name,
    email: d.email,
    phone: d.phone,
    birth_year: d.birthYear,
  });
  return { ...invitation(r), path: String(r.path), existing: (r.existing as IssuedInvitation['existing']) ?? null };
}

export const revokeInvitation = (id: string) => send<void>(`/api/auth/admin/invitations/${id}/`, 'DELETE');

// ── Приглашённый и регистрация (без входа) ──

export async function fetchInvitationCard(token: string): Promise<InvitationCard> {
  const r = await request<Raw>(`/api/auth/invitations/${encodeURIComponent(token)}/`);
  return {
    name: String(r.name),
    email: (r.email as string | null) ?? null,
    phone: (r.phone as string | null) ?? null,
    roleTitle: String(r.role_title),
    invitedBy: (r.invited_by as string | null) ?? null,
    state: r.state as InvitationState,
    expiresAt: String(r.expires_at),
  };
}

export type NewAccount = { email: string; phone: string; password: string; confirmPassword: string };

const accountBody = (a: NewAccount) => ({ email: a.email, phone: a.phone, password: a.password, confirm_password: a.confirmPassword });

/** Принять приглашение: вошедшим, новой учёткой или входом в свою. Ответ — учётка (сессия в куках). */
export function acceptInvitation(
  token: string,
  how: { mode: 'current' } | ({ mode: 'register' } & NewAccount) | { mode: 'login'; email: string; password: string },
): Promise<Raw> {
  const body =
    how.mode === 'register' ? { mode: 'register', ...accountBody(how) } : how.mode === 'login' ? how : { mode: 'current' };
  return send<Raw>(`/api/auth/invitations/${encodeURIComponent(token)}/accept/`, 'POST', body);
}

export const declineInvitation = (token: string) =>
  send<void>(`/api/auth/invitations/${encodeURIComponent(token)}/decline/`, 'POST', {});

export type SignupAs = 'player' | 'referee';

/** Регионы для формы судьи — с сервера, где стоит и проверка. */
export const fetchSignupRegions = async () => (await request<{ regions: string[] }>('/api/auth/signup/')).regions;

/** Регистрация спортсмена или судьи; ответ — учётка, сессия уже в куках. */
export const signup = (as: SignupAs, d: NewAccount & { name: string; region: string; consent: boolean }) =>
  send<Raw>('/api/auth/signup/', 'POST', { as, name: d.name, region: d.region, consent: d.consent, ...accountBody(d) });

// ── Журнал ──

export type AuditQuery = { category?: string; period?: string; person?: string; q?: string; page: number; pageSize: number };

export async function fetchAudit(query: AuditQuery): Promise<AuditPage> {
  const p = new URLSearchParams({ page: String(query.page), page_size: String(query.pageSize) });
  for (const key of ['category', 'period', 'person', 'q'] as const) if (query[key]) p.set(key, query[key]!);
  const body = await request<{ count: number; results: Raw[] }>('/api/audit/?' + p);
  return {
    count: body.count,
    results: body.results.map((e) => {
      const actor = e.actor as Raw;
      return {
        id: Number(e.id),
        at: String(e.at),
        actor: { id: (actor.id as string | null) ?? null, name: String(actor.name ?? ''), roleLabel: String(actor.role_label ?? '') },
        action: String(e.action),
        actionLabel: String(e.action_label),
        category: String(e.category),
        object: (e.object as AuditEntry['object']) ?? null,
        subjectId: (e.subject_id as string | null) ?? null,
        details: (e.details as AuditChange[]) ?? [],
      };
    }),
  };
}
