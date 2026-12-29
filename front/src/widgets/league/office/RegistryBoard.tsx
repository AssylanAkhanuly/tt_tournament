'use client';

/* «Игроки» — реестр ЕЛНТ ✳ (29.12.2026): игроки, которых команды не нашли в реестре и завели сами. Менеджер реестра
   подтверждает, заменяет на уже существующего (дубль) или отклоняет с причиной. HeroUI + Tailwind. */

import { Button, Input, Label, Modal, TextArea, TextField } from '@heroui/react';
import { useEffect, useState } from 'react';

import { birthOf, CHECK_LABEL, decidePlayer, fetchRegistry, searchRegistry, useLoad, type RegistryMatch, type RegistryPlayer } from '@/entities/league';
import { DataTable, type DataColumn } from '@/shared/ui/DataTable';
import { ModalSheet } from '@/shared/ui/ModalSheet';
import { TableTools } from '@/shared/ui/TableTools';

import { CheckChip, Fact, Fault, useAct } from '../team/parts';
import { usePhoneColumns } from '../phoneColumns';

const ALL = 'Все';
const COLUMNS: DataColumn<RegistryPlayer>[] = [
  { id: 'name', label: 'Игрок', rowHeader: true, sortValue: (p) => p.name, render: (p) => <span className="font-medium">{p.name}</span> },
  { id: 'birth', label: 'Дата рождения', sortValue: (p) => p.birth_date, render: (p) => birthOf(p.birth_date) || '—' },
  { id: 'region', label: 'Регион', sortValue: (p) => p.region, render: (p) => p.region },
  { id: 'team', label: 'Команда', sortValue: (p) => p.team, render: (p) => [p.team, p.division].filter(Boolean).join(' · ') || '—' },
  { id: 'similar', label: 'Похожих', align: 'right', sortValue: (p) => p.similar.length, render: (p) => p.similar.length || '—' },
  { id: 'status', label: 'Проверка', sortValue: (p) => p.status, render: (p) => <CheckChip status={p.status} /> },
];

function PlayerDialog({ player, canEdit, onClose, onChanged }: { player: RegistryPlayer; canEdit: boolean; onClose: () => void; onChanged: () => void }) {
  const { act, error, busy } = useAct(onChanged);
  const [q, setQ] = useState('');
  const [found, setFound] = useState<RegistryMatch[]>([]);
  const [rejecting, setRejecting] = useState(false);
  const [comment, setComment] = useState('');
  const open = canEdit && player.status !== 'confirmed';
  useEffect(() => {
    let live = true;
    const t = setTimeout(() => {
      (q.trim().length < 2 ? Promise.resolve([]) : searchRegistry(q)).then((r) => live && setFound(r)).catch(() => live && setFound([]));
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [q]);
  const decide = async (d: Parameters<typeof decidePlayer>[1]) => {
    if (await act(() => decidePlayer(player.id, d))) onClose();
  };
  const matches = q.trim().length < 2 ? player.similar : found;
  return (
    <ModalSheet isOpen onOpenChange={(v) => !v && onClose()} size="md" testId="registry-dialog">
      <Modal.Header>
        <Modal.Heading className="text-lg font-semibold">{player.name}</Modal.Heading>
      </Modal.Header>
      <Modal.Body className="flex flex-col gap-4">
        <div className="rounded-xl border border-neutral-200">
          <Fact label="Дата рождения">{birthOf(player.birth_date) || '—'}</Fact>
          <Fact label="Регион">{player.region}</Fact>
          {player.rank && <Fact label="Разряд">{player.rank}</Fact>}
          {player.team && <Fact label="Команда">{`${player.team} · ${player.division}`}</Fact>}
          <Fact label="Проверка"><CheckChip status={player.status} /></Fact>
          {player.comment && <Fact label="Причина">{player.comment}</Fact>}
        </div>
        {open && !rejecting && (
          <>
            <TextField value={q} onChange={setQ}>
              <Label>Уже есть в реестре</Label>
              <Input className="rounded-xl" placeholder="Фамилия или имя" data-testid="registry-search" />
            </TextField>
            {matches.length > 0 && (
              <ul className="m-0 flex max-h-56 list-none flex-col overflow-y-auto rounded-xl border border-neutral-200 p-0">
                {matches.map((m) => (
                  <li key={m.id} className="flex items-center gap-3 border-b border-neutral-200 px-4 py-2 last:border-b-0" data-testid="registry-match">
                    <span className="min-w-0 flex-1 leading-tight">
                      <span className="block truncate text-[14px] font-medium">{m.name}</span>
                      <span className="block truncate text-[12px] text-neutral-500">{[birthOf(m.birth_date), m.region].filter(Boolean).join(' · ')}</span>
                    </span>
                    <Button size="sm" variant="outline" className="rounded-xl" isDisabled={busy} onPress={() => void decide({ decision: 'replace', with: m.id })} data-testid="registry-replace">
                      Это он
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
        {rejecting && (
          <TextField value={comment} onChange={setComment} autoFocus>
            <Label>Причина</Label>
            <TextArea rows={3} className="rounded-xl" data-testid="registry-comment" />
          </TextField>
        )}
        <Fault text={error} />
      </Modal.Body>
      {open && (
        <Modal.Footer className="flex justify-end gap-2">
          {rejecting ? (
            <Button variant="danger" className="rounded-xl" isDisabled={busy || !comment.trim()} onPress={() => void decide({ decision: 'reject', comment: comment.trim() })} data-testid="registry-reject-confirm">
              Отклонить
            </Button>
          ) : (
            <>
              {player.status === 'pending' && (
                <Button variant="tertiary" className="rounded-xl" onPress={() => setRejecting(true)} data-testid="registry-reject">
                  Отклонить
                </Button>
              )}
              <Button variant="primary" className="rounded-xl" isDisabled={busy} onPress={() => void decide({ decision: 'confirm' })} data-testid="registry-confirm">
                Подтвердить
              </Button>
            </>
          )}
        </Modal.Footer>
      )}
    </ModalSheet>
  );
}

export function RegistryBoard({ canEdit }: { canEdit: boolean }) {
  const columns = usePhoneColumns(COLUMNS, ['name', 'status']);
  const list = useLoad(fetchRegistry, 'league-registry');
  const [state, setState] = useState(ALL);
  const [open, setOpen] = useState<string | null>(null);
  const player = list.data?.find((p) => p.id === open);
  return (
    <>
      <DataTable
        ariaLabel="Игроки на проверке"
        testId="league-registry"
        rows={(list.data ?? []).filter((p) => state === ALL || CHECK_LABEL[p.status] === state)}
        columns={columns}
        getId={(p) => p.id}
        loading={!list.data && !list.error}
        error={list.error}
        empty="Новых игроков нет"
        search={{ placeholder: 'Игрок, команда', testId: 'registry-table-search', text: (p) => `${p.name} ${p.team}` }}
        filters={<TableTools place="filters" groups={[{ label: 'Проверка', items: [ALL, ...Object.values(CHECK_LABEL)], active: state, onPick: setState }]} />}
        onRowAction={(p) => setOpen(p.id)}
        rowProps={(p) => ({ 'data-testid': 'registry-row', 'data-name': p.name, 'data-status': p.status })}
      />
      {player && <PlayerDialog player={player} canEdit={canEdit} onClose={() => setOpen(null)} onChanged={list.reload} />}
    </>
  );
}
