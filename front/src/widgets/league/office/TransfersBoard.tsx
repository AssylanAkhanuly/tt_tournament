'use client';

/* «Передача команд» ✳ (29.12.2026): представитель просит передать команду другой учётке, решает администратор ЕЛНТ. */

import { Button, Chip, Label, Modal, TextArea, TextField } from '@heroui/react';
import { useState } from 'react';

import { dayOf, decideTransfer, fetchTransfers, TRANSFER_STATUS, useLoad, type Transfer, type TransferStatus } from '@/entities/league';
import { DataTable, type DataColumn } from '@/shared/ui/DataTable';
import { ModalSheet } from '@/shared/ui/ModalSheet';

import { Fact, Fault, useAct } from '../team/parts';
import { usePhoneColumns } from '../phoneColumns';

const TONE: Record<TransferStatus, 'warning' | 'success' | 'danger'> = { pending: 'warning', approved: 'success', declined: 'danger' };
const StatusChip = ({ status }: { status: TransferStatus }) => (
  <Chip size="sm" variant="soft" color={TONE[status]} data-testid="transfer-status" data-status={status}>
    {TRANSFER_STATUS[status]}
  </Chip>
);
const COLUMNS: DataColumn<Transfer>[] = [
  { id: 'team', label: 'Команда', rowHeader: true, sortValue: (t) => t.team, render: (t) => <span className="font-medium">{t.team}</span> },
  { id: 'league', label: 'Лига', sortValue: (t) => t.division, render: (t) => `${t.division} · ${t.season}` },
  { id: 'from', label: 'От кого', sortValue: (t) => t.from, render: (t) => t.from || '—' },
  { id: 'to', label: 'Кому', sortValue: (t) => t.to, render: (t) => t.to },
  { id: 'created', label: 'Подана', sortValue: (t) => t.created_at, render: (t) => dayOf(t.created_at) },
  { id: 'status', label: 'Состояние', sortValue: (t) => t.status, render: (t) => <StatusChip status={t.status} /> },
];

function Decision({ row, canEdit, onClose, onChanged }: { row: Transfer; canEdit: boolean; onClose: () => void; onChanged: () => void }) {
  const [declining, setDeclining] = useState(false);
  const [comment, setComment] = useState('');
  const { act, error, busy } = useAct(onChanged);
  const decide = async (d: 'approve' | 'decline') => {
    if (await act(() => decideTransfer(row.id, d, comment.trim()))) onClose();
  };
  return (
    <ModalSheet isOpen onOpenChange={(v) => !v && onClose()} size="sm" testId="transfer-decision">
      <Modal.Header>
        <Modal.Heading className="text-lg font-semibold">{row.team}</Modal.Heading>
      </Modal.Header>
      <Modal.Body className="flex flex-col gap-4">
        <div className="rounded-xl border border-neutral-200">
          <Fact label="Лига">{`${row.division} · ${row.season}`}</Fact>
          <Fact label="От кого">{row.from || '—'}</Fact>
          <Fact label="Кому">{row.to}</Fact>
          <Fact label="Состояние"><StatusChip status={row.status} /></Fact>
          {row.decided_by && <Fact label="Решил">{row.decided_by}</Fact>}
          {row.comment && <Fact label="Причина">{row.comment}</Fact>}
        </div>
        {declining && (
          <TextField value={comment} onChange={setComment} autoFocus>
            <Label>Причина</Label>
            <TextArea rows={3} className="rounded-xl" data-testid="transfer-comment" />
          </TextField>
        )}
        <Fault text={error} />
      </Modal.Body>
      {canEdit && row.status === 'pending' && (
        <Modal.Footer className="flex justify-end gap-2">
          {declining ? (
            <Button variant="danger" className="rounded-xl" isDisabled={busy || !comment.trim()} onPress={() => void decide('decline')} data-testid="transfer-decline-confirm">
              Отказать
            </Button>
          ) : (
            <>
              <Button variant="tertiary" className="rounded-xl" onPress={() => setDeclining(true)} data-testid="transfer-decline">
                Отказать
              </Button>
              <Button variant="primary" className="rounded-xl" isDisabled={busy} onPress={() => void decide('approve')} data-testid="transfer-approve">
                Передать
              </Button>
            </>
          )}
        </Modal.Footer>
      )}
    </ModalSheet>
  );
}

export function TransfersBoard({ canEdit }: { canEdit: boolean }) {
  const columns = usePhoneColumns(COLUMNS, ['team', 'status']);
  const list = useLoad(fetchTransfers, 'league-transfers');
  const [open, setOpen] = useState<string | null>(null);
  const row = list.data?.find((t) => t.id === open);
  return (
    <>
      <DataTable
        ariaLabel="Передача команд"
        testId="league-transfers"
        rows={list.data ?? []}
        columns={columns}
        getId={(t) => t.id}
        loading={!list.data && !list.error}
        error={list.error}
        empty="Заявок на передачу нет"
        search={{ placeholder: 'Команда, человек', testId: 'transfers-search', text: (t) => [t.team, t.from, t.to].join(' ') }}
        onRowAction={(t) => setOpen(t.id)}
        rowProps={(t) => ({ 'data-testid': 'transfer-row', 'data-team': t.team, 'data-status': t.status })}
      />
      {row && <Decision row={row} canEdit={canEdit} onClose={() => setOpen(null)} onChanged={list.reload} />}
    </>
  );
}
