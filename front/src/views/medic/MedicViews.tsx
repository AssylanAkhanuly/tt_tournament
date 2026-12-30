'use client';

/* Кабинет врача соревнований — `/medic` ✳ (22.11.2026, ROLES.md роль 18;
   flows/18 Э18.2–Э18.3; главная схема `flow-tournaments`: «Врач допустил по
   справке?»). «Турниры» — его турниры календарём и таблицей; у турнира —
   «Допуск участников»: таблица участников с решением; щелчок по строке — окно решения ✳ (09.12.2026) с «Допустить» и
   «Не допустить» (с причиной — без неё сервер не примет); «Документы заявок» — файлы заявителей. С назначенным врачом в
   жеребьёвку и расписание идут только допущенные; решать можно, пока
   расписание не отправлено (правила — `tournaments/medical.py`). */

import { Button, Chip, Label, Modal, Spinner, TextArea, TextField, Tooltip } from '@heroui/react';
import { CalendarDays, Check, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';

import { ROLE_COMPETITION_DOCTOR, tournamentIdsFor, useSession } from '@/entities/session';
import { decideMedical, fetchMedical, MEDICAL_LABEL, useApplicationDocuments, useTournament, type ApplicationDocument, type MedicalAdmission, type MedicalRow, type MedicalStatus } from '@/entities/tournament';
import { useLoad } from '@/shared/lib/useLoad';
import { AthleteFiles, DocumentsReview } from '@/features/tournament-application';
import { DataTable, type DataColumn } from '@/shared/ui/DataTable';
import { ModalSheet } from '@/shared/ui/ModalSheet';
import { RoleShell, type RoleNavItem } from '@/views/workspace';
import { boardViews, TournamentBoard, useBoardView, WithEvents } from '@/widgets/tournament-board';
import { PersonName } from '@/shared/ui/PersonName';
import { PersonAvatar } from '@/shared/ui/PersonAvatar';

const NAV: RoleNavItem[] = [{ label: 'Турниры', href: '/medic', icon: <CalendarDays size={16} /> }];

function MedicShell({ active, sub, back, title, children }: {
  active: string;
  sub?: { label: string; href: string; active?: boolean }[];
  back?: { label: string; onPress: () => void };
  title?: string;
  children: ReactNode;
}) {
  return (
    <RoleShell kind={ROLE_COMPETITION_DOCTOR} title="Врач соревнований" nav={NAV} active={active} sub={sub} back={back} pageTitle={title} sections={title ? [] : undefined} bleed>
      {children}
    </RoleShell>
  );
}

export function MedicView() {
  const { user } = useSession();
  return (
    <MedicShell active="Турниры" sub={boardViews('/medic', useBoardView())}>
      <TournamentBoard detailsPath={(id) => `/medic/tournaments/${id}`} canCreate={false} only={tournamentIdsFor(user, ROLE_COMPETITION_DOCTOR)} />
    </MedicShell>
  );
}

const TONE: Record<MedicalStatus, 'success' | 'danger' | 'default'> = { admitted: 'success', denied: 'danger', '': 'default' };

function StatusChip({ row }: { row: MedicalRow }) {
  const chip = (
    <Chip size="sm" variant="soft" color={TONE[row.status]} data-testid="medical-status" data-status={row.status}>
      {MEDICAL_LABEL[row.status]}
    </Chip>
  );
  if (!row.note) return chip;
  return (
    <Tooltip>
      <Tooltip.Trigger aria-label={'Причина: ' + row.note}>{chip}</Tooltip.Trigger>
      <Tooltip.Content>{row.note}</Tooltip.Content>
    </Tooltip>
  );
}

/** Решение врача по спортсмену — окном ✳ (09.12.2026, просьба владельца продукта: «не в строке, а через диалог»):
 *  открывается щелчком по строке. Спортсмен, текущее решение, кто решил; «Допустить» или «Не допустить» — с причиной,
 *  без неё кнопка неактивна (и сервер не примет). */
function DecisionDialog({ row, files, onClose, onDecide }: { row: MedicalRow | null; files: ApplicationDocument[] | null; onClose: () => void; onDecide: (status: MedicalStatus, note: string) => Promise<void> }) {
  const [note, setNote] = useState(row?.note ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (status: MedicalStatus) => {
    setBusy(true);
    setError(null);
    try {
      await onDecide(status, status === 'denied' ? note : '');
      onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <ModalSheet isOpen={!!row} onOpenChange={(v) => !v && onClose()} size="sm" testId="medical-decision">
      <Modal.Header>
        <Modal.Heading className="flex items-center gap-3 text-lg font-semibold">
          {row && <PersonAvatar name={row.name} src={row.avatar} id={row.userId} sex={row.sex} size="lg" />}
          {row?.name}
        </Modal.Heading>
      </Modal.Header>
      {row && (
        <Modal.Body className="flex flex-col gap-3">
          <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[14px]">
            <dt className="text-neutral-500">Год рождения</dt>
            <dd className="m-0">{row.birthYear ?? '—'}</dd>
            <dt className="text-neutral-500">Регион</dt>
            <dd className="m-0">{row.region || '—'}</dd>
            <dt className="text-neutral-500">Допуск</dt>
            <dd className="m-0">
              <StatusChip row={row} />
            </dd>
            {row.by && (
              <>
                <dt className="text-neutral-500">Решил</dt>
                <dd className="m-0">{row.by}</dd>
              </>
            )}
            {files && (
              <>
                <dt className="text-neutral-500">Документы</dt>
                <dd className="m-0 min-w-0">
                  <AthleteFiles files={files} testId="medical-documents" />
                </dd>
              </>
            )}
          </dl>
          <TextField value={note} onChange={setNote}>
            <Label>Причина недопуска</Label>
            <TextArea rows={3} className="rounded-xl" data-testid="medical-note" />
          </TextField>
          {error && <p className="m-0 text-[13px] text-red-600">{error}</p>}
        </Modal.Body>
      )}
      <Modal.Footer className="flex flex-wrap justify-end gap-2">
        <Button variant="danger-soft" className="rounded-xl" isDisabled={busy || !note.trim()} onPress={() => void run('denied')} data-testid="medical-deny-submit">
          <X size={15} /> Не допустить
        </Button>
        <Button variant="primary" className="rounded-xl" isDisabled={busy || row?.status === 'admitted'} onPress={() => void run('admitted')} data-testid="medical-admit">
          <Check size={15} /> Допустить
        </Button>
      </Modal.Footer>
    </ModalSheet>
  );
}

function Admission({ tournamentId }: { tournamentId: string }) {
  const loaded = useLoad(() => fetchMedical(tournamentId), tournamentId + ':medical');
  const [fresh, setFresh] = useState<MedicalAdmission | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<MedicalRow | null>(null);
  const docs = useApplicationDocuments(tournamentId);
  const data = fresh ?? loaded.data;
  const decide = (row: MedicalRow, status: MedicalStatus, note = '') =>
    decideMedical(tournamentId, row.userId, status, note).then((d) => {
      setFresh(d);
      setError(null);
    });

  const columns: DataColumn<MedicalRow>[] = [
    { id: 'name', label: 'Спортсмен', rowHeader: true, sortValue: (r) => r.name, render: (r) => <PersonName name={r.name} src={r.avatar} id={r.userId} sex={r.sex} /> },
    { id: 'year', label: 'Год рождения', sortValue: (r) => r.birthYear ?? 0, render: (r) => r.birthYear ?? '—' },
    { id: 'region', label: 'Регион', sortValue: (r) => r.region, render: (r) => r.region || '—' },
    { id: 'status', label: 'Допуск', sortValue: (r) => r.status, render: (r) => <StatusChip row={r} /> },
    { id: 'by', label: 'Решил', sortable: false, render: (r) => r.by || '—' },
  ];

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {error && <p className="m-0 px-6 py-2 text-[13px] text-red-600">{error}</p>}
      <DataTable
        ariaLabel="Допуск участников"
        testId="medical-admission"
        rows={data?.participants ?? []}
        columns={columns}
        getId={(r) => r.userId}
        loading={!data && !loaded.error}
        error={loaded.error}
        empty="Участников нет"
        search={{ placeholder: 'Фамилия или регион', text: (r) => r.name + ' ' + r.region }}
        count={(n) => n + ' всего'}
        defaultSort={{ column: 'name', direction: 'ascending' }}
        rowProps={(r) => ({ 'data-testid': 'medical-row', 'data-name': r.name })}
        onRowAction={data?.canDecide ? (r) => setOpen(r) : undefined}
        // Документы к заявкам ✳ (09.12.2026, ADMISSION.md): врач смотрит их перед допуском.
        actions={<DocumentsReview tournamentId={tournamentId} />}
      />
      <DecisionDialog key={open?.userId ?? 'none'} row={open} files={docs.data && (docs.data.required || docs.data.documents.length) ? docs.data.documents.filter((d) => d.athlete.id === open?.userId) : null} onClose={() => setOpen(null)} onDecide={(status, note) => decide(open!, status, note)} />
    </div>
  );
}

// Заголовка и «назад» нет ✳ (09.12.2026, просьба владельца продукта): к турнирам ведёт меню «Турниры».
export function MedicTournamentView({ id }: { id: string }) {
  const tournament = useTournament(id);
  return (
    <MedicShell active="Турниры">
      {tournament.error ? <p className="p-6 text-[13px] text-red-600">{tournament.error}</p> : !tournament.data ? <Spinner className="m-auto self-center" /> : <WithEvents t={tournament.data} inline><Admission key={id} tournamentId={id} /></WithEvents>}
    </MedicShell>
  );
}
