'use client';

/* «Пользователи и роли» кабинета администратора федерации ✳ (30.11.2026, flows/01 Э1.5, Э1.10, Э1.11;
   ACCESS.md). Два вида раздела — подпунктами в сайдбаре: «Учётные записи» (по умолчанию) и
   «Приглашения» (`?view=invitations`).

   Учётные записи — общий `DataTable` в серверном режиме: людей тысячи, поиск, отбор и страницы считает
   сервер. Отбор — «Роль» и «Учётная запись» (активные / выключенные). Строка открывает карточку
   справа (`UserPanel`), её id — в адресе (`?user=`), так на карточку ведёт и ссылка из журнала.
   «Пригласить» — справа в полосе над таблицей.

   Реестры по флоу — четыре вкладки (спортсмены, судьи, тренеры, клубы) со своими колонками: взнос,
   категория судьи, клуб и тренер спортсмена. Этих данных в системе пока нет, поэтому здесь один список
   учётных записей с отбором по роли (ACCESS.md «Чего ещё нет»). */

import { AlertDialog, Button, Chip } from '@heroui/react';
import { UserPlus } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useMemo, useState, type ReactNode } from 'react';

import {
  fetchInvitations,
  fetchUsers,
  revokeInvitation,
  useAccessOptions,
  type AccessOptions,
  type AdminUser,
  type Invitation,
} from '@/entities/access';
import { useSession } from '@/entities/session';
import { InviteDialog, UserPanel } from '@/features/user-admin';
import { useNarrow } from '@/shared/kit/app';
import { useLoad } from '@/shared/lib/useLoad';
import { DataTable, type DataColumn } from '@/shared/ui/DataTable';
import { AlertSheet } from '@/shared/ui/ModalSheet';
import { TableTools } from '@/shared/ui/TableTools';

import { AdminShell } from './AdminShell';

const PAGE_SIZE = 50;
const ALL_ROLES = 'Все роли';
const NO_ROLE = 'Без роли';
const STATUSES: [string, 'active' | 'inactive' | undefined][] = [
  ['Все', undefined],
  ['Активные', 'active'],
  ['Выключенные', 'inactive'],
];

const date = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('ru-RU') : '—');

function RoleChips({ user }: { user: AdminUser }) {
  if (!user.roles.length) return <span className="text-neutral-400">—</span>;
  return (
    <span className="flex flex-wrap gap-1">
      {user.roles.map((r) => (
        <Chip key={r.id} size="sm" variant="soft" className="max-w-full" data-testid="user-row-role">
          <span className="truncate">
            {r.label}
            {r.scopeLabel && ' · ' + r.scopeLabel}
          </span>
        </Chip>
      ))}
    </span>
  );
}

function Name({ user }: { user: AdminUser }) {
  return (
    <span className="block min-w-0 leading-tight">
      <span className={'block truncate font-medium ' + (user.isActive ? '' : 'text-neutral-400 line-through')}>{user.name}</span>
      {user.email && <span className="block truncate text-[12px] text-neutral-500">{user.email}</span>}
    </span>
  );
}

const WIDE: DataColumn<AdminUser>[] = [
  { id: 'name', label: 'Пользователь', rowHeader: true, className: 'w-[28%]', render: (u) => <Name user={u} /> },
  { id: 'roles', label: 'Роли', render: (u) => <RoleChips user={u} /> },
  { id: 'phone', label: 'Телефон', className: 'w-40', render: (u) => <span className="tabular-nums text-neutral-600">{u.phone ?? '—'}</span> },
  { id: 'login', label: 'Последний вход', className: 'w-36', render: (u) => <span className="tabular-nums text-neutral-600">{date(u.lastLogin)}</span> },
  {
    id: 'state',
    label: 'Учётная запись',
    className: 'w-36',
    render: (u) =>
      u.isActive ? (
        <span className="text-neutral-500">активна</span>
      ) : (
        <Chip size="sm" color="danger" variant="soft" data-testid="user-row-inactive">
          выключена
        </Chip>
      ),
  },
];

const NARROW: DataColumn<AdminUser>[] = [
  {
    id: 'name',
    label: 'Пользователь',
    rowHeader: true,
    render: (u) => (
      <span className="flex min-w-0 flex-col gap-1">
        <Name user={u} />
        <RoleChips user={u} />
      </span>
    ),
  },
];

function UsersTable({ options, invite }: { options: AccessOptions | null; invite: ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const narrow = useNarrow();
  const { user: me } = useSession();
  const [q, setQ] = useState('');
  const [role, setRole] = useState(ALL_ROLES);
  const [status, setStatus] = useState(STATUSES[0][0]);
  const [page, setPage] = useState(0);
  const openId = params.get('user');

  const roleKind = role === NO_ROLE ? 'none' : options?.roles.find((r) => r.label === role)?.kind;
  const query = useMemo(
    () => ({
      q: q.trim() || undefined,
      role: role === ALL_ROLES ? undefined : roleKind,
      status: STATUSES.find(([l]) => l === status)?.[1],
      page: page + 1,
      pageSize: PAGE_SIZE,
    }),
    [q, role, roleKind, status, page],
  );
  const users = useLoad(() => fetchUsers(query), JSON.stringify(query));

  const open = (id: string | null) => {
    const next = new URLSearchParams(params.toString());
    if (id) next.set('user', id);
    else next.delete('user');
    router.replace(path + (next.toString() ? '?' + next : ''), { scroll: false });
  };

  return (
    <>
      <DataTable
        ariaLabel="Пользователи"
        testId="users"
        rows={users.data?.results ?? []}
        columns={narrow ? NARROW : WIDE}
        fixed={narrow}
        getId={(u) => u.id}
        loading={!users.data && !users.error}
        error={users.error ? 'Список не загрузился: ' + users.error : null}
        empty="Никого не нашлось"
        search={{ placeholder: 'Имя, почта или телефон', testId: 'users-search' }}
        filters={
          <TableTools
            place="filters"
            groups={[
              {
                label: 'Роль',
                items: [ALL_ROLES, ...(options?.roles ?? []).map((r) => r.label), NO_ROLE],
                active: role,
                onPick: (v) => {
                  setRole(v);
                  setPage(0);
                },
              },
              {
                label: 'Учётная запись',
                items: STATUSES.map(([l]) => l),
                active: status,
                onPick: (v) => {
                  setStatus(v);
                  setPage(0);
                },
              },
            ]}
          />
        }
        actions={invite}
        onRowAction={(u) => open(u.id)}
        rowProps={(u) => ({ 'data-testid': 'user-row', 'data-user': u.name, 'data-active': u.isActive ? 'yes' : 'no' })}
        server={{
          query: q,
          onQuery: (v) => {
            setQ(v);
            setPage(0);
          },
          sort: null,
          onSort: () => {},
          page,
          pages: Math.ceil((users.data?.count ?? 0) / PAGE_SIZE),
          onPage: setPage,
        }}
      />
      <UserPanel
        userId={openId}
        selfId={me?.id ?? null}
        options={options}
        onClose={() => open(null)}
        onChanged={users.reload}
        onOpenLog={(id) => router.push('/dashboard/log?person=' + id)}
      />
    </>
  );
}

const STATE_COLOR: Record<Invitation['state'], 'default' | 'success' | 'warning' | 'danger'> = {
  pending: 'warning',
  accepted: 'success',
  expired: 'default',
  declined: 'danger',
  revoked: 'default',
};

function InvitationsTable({ tick, invite }: { tick: number; invite: ReactNode }) {
  const narrow = useNarrow();
  const list = useLoad(fetchInvitations, 'invitations#' + tick);
  const [revoking, setRevoking] = useState<Invitation | null>(null);
  const [error, setError] = useState<string | null>(null);

  const state = (i: Invitation) => (
    <Chip size="sm" variant="soft" color={STATE_COLOR[i.state]} data-testid="invitation-state" data-state={i.state}>
      {i.stateLabel}
    </Chip>
  );
  const who = (i: Invitation) => (
    <span className="block min-w-0 leading-tight">
      <span className="block truncate font-medium">{i.name}</span>
      <span className="block truncate text-[12px] text-neutral-500">{[i.email, i.phone].filter(Boolean).join(' · ')}</span>
    </span>
  );
  const columns: DataColumn<Invitation>[] = narrow
    ? [
        {
          id: 'name',
          label: 'Приглашённый',
          rowHeader: true,
          render: (i) => (
            <span className="flex min-w-0 flex-col gap-1">
              {who(i)}
              <span className="text-[12px] text-neutral-600">{i.roleTitle}</span>
              {state(i)}
            </span>
          ),
        },
      ]
    : [
        { id: 'name', label: 'Приглашённый', rowHeader: true, sortValue: (i) => i.name, render: who },
        { id: 'role', label: 'Роль', sortValue: (i) => i.roleTitle, render: (i) => i.roleTitle },
        { id: 'by', label: 'Пригласил', render: (i) => <span className="text-neutral-600">{i.createdBy ?? '—'}</span> },
        { id: 'at', label: 'Выпущено', className: 'w-32', sortValue: (i) => i.createdAt, descFirst: true, render: (i) => <span className="tabular-nums">{date(i.createdAt)}</span> },
        { id: 'state', label: 'Состояние', className: 'w-36', sortValue: (i) => i.stateLabel, render: state },
      ];

  async function revoke(i: Invitation) {
    setError(null);
    try {
      await revokeInvitation(i.id);
      list.reload();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <>
      <DataTable
        ariaLabel="Приглашения"
        testId="invitations"
        rows={list.data ?? []}
        columns={columns}
        fixed={narrow}
        getId={(i) => i.id}
        loading={!list.data && !list.error}
        error={list.error || error ? (list.error ? 'Список не загрузился: ' + list.error : error) : null}
        empty="Приглашений нет"
        search={{ placeholder: 'Имя или контакт', text: (i) => [i.name, i.email, i.phone, i.roleTitle].join(' ') }}
        actions={invite}
        onRowAction={(i) => i.state === 'pending' && setRevoking(i)}
        rowProps={(i) => ({ 'data-testid': 'invitation-row', 'data-name': i.name, 'data-state': i.state })}
      />
      <AlertSheet isOpen={!!revoking} onOpenChange={(o) => !o && setRevoking(null)} testId="invitation-revoke">
        <AlertDialog.Header>
          <AlertDialog.Icon status="danger" />
          <AlertDialog.Heading>Отозвать приглашение?</AlertDialog.Heading>
        </AlertDialog.Header>
        <AlertDialog.Body>
          <p className="m-0 text-[14px]">
            {revoking?.name} · {revoking?.roleTitle}
          </p>
        </AlertDialog.Body>
        <AlertDialog.Footer>
          <Button variant="tertiary" className="rounded-xl" onPress={() => setRevoking(null)}>
            Отмена
          </Button>
          <Button
            variant="danger"
            className="rounded-xl"
            onPress={() => {
              const i = revoking;
              setRevoking(null);
              if (i) void revoke(i);
            }}
            data-testid="invitation-revoke-submit"
          >
            Отозвать
          </Button>
        </AlertDialog.Footer>
      </AlertSheet>
    </>
  );
}

export function AdminUsersView() {
  const router = useRouter();
  const view = useSearchParams().get('view') === 'invitations' ? 'invitations' : 'users';
  const options = useAccessOptions(true);
  const [inviting, setInviting] = useState(false);
  const [tick, setTick] = useState(0);
  const narrow = useNarrow();
  // На десктопе — кнопка справа в полосе над таблицей; на телефоне — круглая «+» (ниже).
  const invite = narrow ? null : (
    <Button variant="primary" className="rounded-xl" onPress={() => setInviting(true)} data-testid="invite-open">
      <UserPlus size={16} /> Пригласить
    </Button>
  );

  return (
    <AdminShell
      active="Пользователи"
      bleed
      sub={[
        { label: 'Учётные записи', href: '/dashboard/users', active: view === 'users' },
        { label: 'Приглашения', href: '/dashboard/users?view=invitations', active: view === 'invitations' },
      ]}
    >
      <div className="relative flex min-h-0 flex-1 flex-col">
        {view === 'users' ? (
          <UsersTable options={options.data} invite={invite} />
        ) : (
          <InvitationsTable tick={tick} invite={invite} />
        )}
        {/* На телефоне «Пригласить» — круглая «+» в правом нижнем углу, как «Новый турнир» в календаре. */}
        {narrow && (
          <Button
            isIconOnly
            variant="primary"
            aria-label="Пригласить"
            className="absolute bottom-24 right-4 size-14 rounded-full shadow-lg"
            onPress={() => setInviting(true)}
            data-testid="invite-open"
          >
            <UserPlus size={22} />
          </Button>
        )}
      </div>
      <InviteDialog
        isOpen={inviting}
        options={options.data}
        onClose={() => setInviting(false)}
        onIssued={() => setTick((t) => t + 1)}
        onOpenUser={(id) => router.push('/dashboard/users?user=' + id)}
      />
    </AdminShell>
  );
}
