'use client';

/* Карточка пользователя (flows/01 Э1.5) ✳ (30.11.2026) — панель справа, на телефоне снизу (`SidePanel`).
   Контакты и даты, «Роли» — роль, её область, кто выдал и когда, у каждой «Отозвать» с подтверждением;
   в подвале — «Действия по человеку» (журнал с отбором по нему), «Выключить» / «Включить» учётку и
   «Выдать роль». Своя роль администратора и своя учётка не отзываются и не выключаются — сервер всё
   равно откажет, а неактивная кнопка понятнее отказа. HeroUI + Tailwind. */

import { AlertDialog, Button, Chip, Drawer, Spinner, Tooltip } from '@heroui/react';
import { History, Power, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';

import { fetchUser, revokeRole, setActive, type AccessOptions, type AdminUser, type UserRole } from '@/entities/access';
import { useLoad } from '@/shared/lib/useLoad';
import { AlertSheet } from '@/shared/ui/ModalSheet';
import { SideContent, SideDialog } from '@/shared/ui/SidePanel';

import { GrantRoleDialog } from './GrantRoleDialog';

const date = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('ru-RU') : '—');

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-3 text-[14px]">
      <span className="text-neutral-500">{label}</span>
      <span className="min-w-0 truncate text-right font-medium">{children}</span>
    </div>
  );
}

type Confirm = { what: 'revoke'; role: UserRole } | { what: 'active' } | null;

export function UserPanel({
  userId,
  selfId,
  options,
  onClose,
  onChanged,
  onOpenLog,
}: {
  userId: string | null;
  /** Кто смотрит — свою учётку и свою роль администратора не трогает. */
  selfId: string | null;
  options: AccessOptions | null;
  onClose: () => void;
  /** Что-то поменялось — таблица перечитывается. */
  onChanged: () => void;
  onOpenLog: (userId: string) => void;
}) {
  const loaded = useLoad(() => (userId ? fetchUser(userId) : Promise.resolve(null)), userId ?? 'none');
  const [fresh, setFresh] = useState<AdminUser | null>(null);
  const user = fresh && fresh.id === userId ? fresh : loaded.data;
  const [granting, setGranting] = useState(false);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const self = !!user && user.id === selfId;

  function changed(u: AdminUser) {
    setFresh(u);
    onChanged();
  }

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function apply() {
    const c = confirm;
    setConfirm(null);
    if (!user || !c) return;
    if (c.what === 'revoke') {
      void run(async () => {
        await revokeRole(user.id, c.role.id);
        changed(await fetchUser(user.id));
      });
    } else {
      void run(async () => changed(await setActive(user.id, !user.isActive)));
    }
  }

  return (
    <>
      <Drawer.Backdrop
        isOpen={!!userId}
        onOpenChange={(open) => {
          if (!open) {
            setError(null);
            onClose();
          }
        }}
      >
        <SideContent>
          <SideDialog className="sm:w-[30rem]" data-testid="user-panel">
            <Drawer.CloseTrigger aria-label="Закрыть" />
            <Drawer.Header className="border-b border-neutral-200 pb-4">
              <Drawer.Heading className="flex items-center gap-2 text-lg font-semibold">
                <span className="min-w-0 truncate" data-testid="user-panel-name">
                  {user?.name ?? ''}
                </span>
                {user && !user.isActive && (
                  <Chip size="sm" color="danger" variant="soft" data-testid="user-panel-inactive">
                    выключена
                  </Chip>
                )}
              </Drawer.Heading>
            </Drawer.Header>
            <Drawer.Body className="pt-1">
              {!user ? (
                loaded.error ? (
                  <p className="text-[13px] text-red-600">{loaded.error}</p>
                ) : (
                  <Spinner className="mx-auto my-6 block" />
                )
              ) : (
                <>
                  <div className="divide-y divide-neutral-100 border-b border-neutral-100">
                    <Fact label="Почта">{user.email ?? '—'}</Fact>
                    <Fact label="Телефон">{user.phone ?? '—'}</Fact>
                    <Fact label="Заведена">{date(user.createdAt)}</Fact>
                    <Fact label="Последний вход">{date(user.lastLogin)}</Fact>
                  </div>
                  <h3 className="m-0 pb-1 pt-5 text-[13px] font-semibold text-neutral-500">Роли</h3>
                  {user.roles.length === 0 ? (
                    <p className="m-0 py-2 text-[13px] text-neutral-500" data-testid="user-roles-empty">
                      Ролей нет
                    </p>
                  ) : (
                    <ul className="m-0 flex list-none flex-col divide-y divide-neutral-100 p-0" data-testid="user-roles">
                      {user.roles.map((r) => {
                        const own = self && r.kind === 'federation_admin';
                        return (
                          <li key={r.id} className="flex items-center gap-3 py-2.5" data-testid="user-role" data-kind={r.kind}>
                            <span className="min-w-0 flex-1 leading-tight">
                              <span className="block text-[14px] font-medium">
                                {r.label}
                                {r.scopeLabel && <span className="font-normal text-neutral-500"> · {r.scopeLabel}</span>}
                              </span>
                              <span className="block text-[12px] text-neutral-500">
                                {[r.grantedBy, date(r.grantedAt)].filter(Boolean).join(' · ')}
                              </span>
                            </span>
                            <Tooltip>
                              <Button
                                isIconOnly
                                size="sm"
                                variant="ghost"
                                aria-label={'Отозвать: ' + r.label}
                                className="rounded-xl text-red-600"
                                isDisabled={busy || own}
                                onPress={() => setConfirm({ what: 'revoke', role: r })}
                                data-testid="role-revoke"
                              >
                                <X size={16} />
                              </Button>
                              <Tooltip.Content>Отозвать</Tooltip.Content>
                            </Tooltip>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                  {error && (
                    <p className="m-0 pt-3 text-[13px] text-red-600" role="alert" data-testid="user-panel-error">
                      {error}
                    </p>
                  )}
                </>
              )}
            </Drawer.Body>
            <Drawer.Footer className="flex items-center gap-2">
              <Tooltip>
                <Button
                  isIconOnly
                  variant="tertiary"
                  aria-label="Действия по человеку"
                  className="rounded-xl"
                  isDisabled={!user}
                  onPress={() => user && onOpenLog(user.id)}
                  data-testid="user-log-open"
                >
                  <History size={18} />
                </Button>
                <Tooltip.Content>Действия по человеку</Tooltip.Content>
              </Tooltip>
              <Tooltip>
                <Button
                  isIconOnly
                  variant="tertiary"
                  aria-label={user?.isActive === false ? 'Включить учётную запись' : 'Выключить учётную запись'}
                  className={'rounded-xl ' + (user?.isActive === false ? 'text-green-700' : 'text-red-600')}
                  isDisabled={!user || busy || self}
                  onPress={() => setConfirm({ what: 'active' })}
                  data-testid="user-toggle-active"
                >
                  <Power size={18} />
                </Button>
                <Tooltip.Content>{user?.isActive === false ? 'Включить учётную запись' : 'Выключить учётную запись'}</Tooltip.Content>
              </Tooltip>
              <div className="flex-1 max-md:hidden" />
              <Button
                variant="primary"
                className="rounded-xl"
                isDisabled={!user || busy}
                onPress={() => setGranting(true)}
                data-testid="grant-open"
              >
                Выдать роль
              </Button>
            </Drawer.Footer>
          </SideDialog>
        </SideContent>
      </Drawer.Backdrop>

      {user && (
        <GrantRoleDialog user={user} options={options} isOpen={granting} onClose={() => setGranting(false)} onGranted={changed} />
      )}

      <AlertSheet isOpen={!!confirm} onOpenChange={(open) => !open && setConfirm(null)} testId="user-confirm">
        <AlertDialog.Header>
          <AlertDialog.Icon status="danger" />
          <AlertDialog.Heading>
            {confirm?.what === 'revoke'
              ? 'Отозвать роль?'
              : user?.isActive
                ? 'Выключить учётную запись?'
                : 'Включить учётную запись?'}
          </AlertDialog.Heading>
        </AlertDialog.Header>
        <AlertDialog.Body>
          <p className="m-0 text-[14px]">
            {user?.name}
            {confirm?.what === 'revoke' && (
              <>
                {' — '}
                {confirm.role.label}
                {confirm.role.scopeLabel && ' · ' + confirm.role.scopeLabel}
              </>
            )}
          </p>
        </AlertDialog.Body>
        <AlertDialog.Footer>
          <Button variant="tertiary" className="rounded-xl" onPress={() => setConfirm(null)}>
            Отмена
          </Button>
          <Button
            variant={confirm?.what === 'active' && !user?.isActive ? 'primary' : 'danger'}
            className="rounded-xl"
            onPress={apply}
            data-testid="user-confirm-submit"
          >
            {confirm?.what === 'revoke' ? 'Отозвать' : user?.isActive ? 'Выключить' : 'Включить'}
          </Button>
        </AlertDialog.Footer>
      </AlertSheet>
    </>
  );
}
