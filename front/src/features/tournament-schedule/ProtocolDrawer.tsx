'use client';

/* Итоговый протокол ✳ (30.11.2026; TZ §4.3, §4.8; flows/06 Э6.7, Э6.9; решение совещания 04.11.2026). В полосе
   «Расписания» — значок состояния и «Протокол»; справа панель: состояние, кто и когда закрыл, до какого
   времени идёт правка, правки счёта с основаниями (журнал), после завершения — изменение рейтинга. Закрывает
   протокол только главный судья и только сыгранный турнир (`canClose` с сервера), с подтверждением; сутки
   после этого правит счёт только он, потом турнир завершается и рейтинг пересчитывается — это делает сервер
   (`tournaments/protocol.ts`). Печатной формы нет — бланк ждём от федерации (QUESTIONS 15.1). */

import { AlertDialog, Button, Chip, Drawer } from '@heroui/react';
import { FileCheck2, Lock } from 'lucide-react';
import { useEffect, useState } from 'react';

import { closeProtocol, useProtocol, type ProtocolState, type TournamentProtocol } from '@/entities/tournament';
import { DataTable } from '@/shared/ui/DataTable';
import { AlertSheet } from '@/shared/ui/ModalSheet';
import { SideContent, SideDialog } from '@/shared/ui/SidePanel';

import { RATING_COLUMNS } from './ratingColumns';

const pad = (n: number) => String(n).padStart(2, '0');
const when = (d: Date) => pad(d.getDate()) + '.' + pad(d.getMonth() + 1) + ', ' + pad(d.getHours()) + ':' + pad(d.getMinutes());

const STATE_LABEL: Record<ProtocolState, string> = {
  playing: 'Идёт',
  played: 'Сыгран',
  closed: 'Закрыт',
  final: 'Закрыт окончательно',
};

/** Значок в полосе: сыгран — «Сыгран», сутки правки — «Правка до …», после — «Протокол закрыт». */
function StateChip({ p }: { p: TournamentProtocol }) {
  if (p.state === 'playing') return null;
  const [label, color] =
    p.state === 'played'
      ? ['Сыгран', 'accent' as const]
      : p.state === 'closed'
        ? ['Правка до ' + (p.editableUntil ? when(p.editableUntil) : '—'), 'warning' as const]
        : ['Протокол закрыт', 'success' as const];
  return (
    <Chip size="sm" variant="soft" color={color} data-testid="protocol-state" data-state={p.state}>
      {label}
    </Chip>
  );
}

function Fact({ label, children, testId }: { label: string; children: React.ReactNode; testId?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2 text-[14px]" data-testid={testId}>
      <span className="text-neutral-500">{label}</span>
      <span className="text-right font-medium">{children}</span>
    </div>
  );
}

function CloseButton({ p, onClose, busy }: { p: TournamentProtocol; onClose: () => void; busy: boolean }) {
  const until = new Date(Date.now() + 24 * 3600_000);
  return (
    <AlertDialog>
      <Button variant="primary" className="rounded-xl" isDisabled={busy || !p.canClose} data-testid="protocol-close">
        <Lock size={16} /> Закрыть протокол
      </Button>
      <AlertSheet className="rounded-xl" testId="protocol-close-confirm">
        <AlertDialog.Header>
          <AlertDialog.Icon status="warning" />
          <AlertDialog.Heading>Закрыть итоговый протокол?</AlertDialog.Heading>
        </AlertDialog.Header>
        <AlertDialog.Body>
          <p className="text-[14px]">Правка до {when(until)}</p>
        </AlertDialog.Body>
        <AlertDialog.Footer>
          <Button slot="close" variant="tertiary" className="rounded-xl">
            Отмена
          </Button>
          <Button slot="close" variant="primary" className="rounded-xl" onPress={onClose} data-testid="protocol-close-ok">
            Закрыть
          </Button>
        </AlertDialog.Footer>
      </AlertSheet>
    </AlertDialog>
  );
}

export function ProtocolDrawer({ tournamentId, rev, onChanged }: { tournamentId: string; rev: number; onChanged: () => void }) {
  const loaded = useProtocol(tournamentId);
  const { reload } = loaded;
  // Правка счёта или перечитанное расписание — протокол тоже перечитывается (правки, состояние).
  useEffect(() => {
    if (rev) reload();
  }, [rev, reload]);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const p = loaded.data;
  if (!p) return null;

  async function close() {
    setBusy(true);
    setError(null);
    try {
      await closeProtocol(tournamentId);
      reload();
      onChanged();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <StateChip p={p} />
      {/* На телефоне — значок: полоса над таблицей узкая. */}
      <Button variant="outline" size="sm" className="rounded-xl" aria-label="Протокол" onPress={() => setOpen(true)} data-testid="protocol-open">
        <FileCheck2 size={16} /> <span className="max-md:hidden">Протокол</span>
      </Button>
      <Drawer.Backdrop isOpen={open} onOpenChange={setOpen}>
        <SideContent>
          <SideDialog className="sm:w-[34rem]" data-testid="protocol-drawer" data-state={p.state}>
            <Drawer.CloseTrigger aria-label="Закрыть" />
            <Drawer.Header className="border-b border-neutral-200 pb-4">
              <Drawer.Heading className="text-lg font-semibold">Итоговый протокол</Drawer.Heading>
            </Drawer.Header>
            <Drawer.Body className="flex flex-col gap-5 pt-4">
              <div className="divide-y divide-neutral-100">
                <Fact label="Состояние" testId="protocol-state-row">
                  {STATE_LABEL[p.state]}
                </Fact>
                {p.closedAt && (
                  <Fact label="Закрыт" testId="protocol-closed">
                    {when(p.closedAt)}
                    {p.closedBy ? ' · ' + p.closedBy : ''}
                  </Fact>
                )}
                {p.state === 'closed' && p.editableUntil && (
                  <Fact label="Правка до" testId="protocol-until">
                    {when(p.editableUntil)}
                  </Fact>
                )}
              </div>

              <section data-testid="protocol-corrections">
                <h3 className="m-0 mb-2 text-[14px] font-semibold">Правки счёта</h3>
                {p.corrections.length ? (
                  <ul className="m-0 flex list-none flex-col divide-y divide-neutral-100 p-0">
                    {p.corrections.map((c, i) => (
                      <li key={i} className="flex flex-col gap-0.5 py-2 text-[13px]" data-testid="protocol-correction">
                        <span className="flex items-baseline gap-2">
                          <span className="font-semibold">{c.match}</span>
                          <span className="min-w-0 flex-1 truncate text-neutral-600">
                            {c.player1} — {c.player2}
                          </span>
                          <span className="font-semibold tabular-nums">
                            {c.score1}:{c.score2}
                          </span>
                        </span>
                        <span className="text-neutral-800" data-testid="protocol-correction-reason">
                          {c.reason}
                        </span>
                        <span className="text-[12px] text-neutral-500">
                          {c.by} · {when(new Date(c.at))}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="m-0 text-[13px] text-neutral-500">Правок нет</p>
                )}
              </section>

              {p.state === 'final' && (
                <section className="-mx-6 flex min-h-48 flex-col" data-testid="protocol-rating">
                  <h3 className="m-0 mb-1 px-6 text-[14px] font-semibold">Рейтинг</h3>
                  <DataTable
                    ariaLabel="Изменение рейтинга"
                    testId="protocol-rating-table"
                    rows={p.ratingChanges}
                    columns={RATING_COLUMNS}
                    getId={(c) => c.player.id}
                    defaultSort={{ column: 'delta', direction: 'descending' }}
                    pageSize={50}
                    empty={p.isRating ? 'Изменений нет' : 'Турнир не рейтинговый'}
                    rowProps={(c) => ({ 'data-testid': 'protocol-rating-row', 'data-player': c.player.name })}
                  />
                </section>
              )}
              {error && (
                <p className="m-0 text-[13px] text-red-600" data-testid="protocol-error">
                  {error}
                </p>
              )}
            </Drawer.Body>
            {p.canClose && (
              <Drawer.Footer className="flex justify-end gap-2">
                <CloseButton p={p} busy={busy} onClose={() => void close()} />
              </Drawer.Footer>
            )}
          </SideDialog>
        </SideContent>
      </Drawer.Backdrop>
    </>
  );
}
