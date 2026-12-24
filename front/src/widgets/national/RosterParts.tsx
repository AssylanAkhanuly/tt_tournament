'use client';

/* Части состава национальной команды ✳ (19.11.2026, NATIONAL.md; флоу
   Э11.1): значок допуска, списки состава и группы, окно «Внести в сборную»
   (поиск спортсмена, состав, группа) и вид состава таблицей (`RosterTable`).
   Состав — `RosterBoard`: карточки или эта таблица, переключатель над ними
   ✳ (22.11.2026). HeroUI + Tailwind. */

import { Button, Chip, ListBox, Modal, SearchField, Spinner, useOverlayState } from '@heroui/react';
import { Plus } from 'lucide-react';
import { useEffect, useState } from 'react';

import {
  addMember,
  AGE_GROUP_LABEL,
  dmy,
  fetchMemberCandidates,
  SQUAD_LABEL,
  type AgeGroup,
  type Clearance,
  type NationalPerson,
  type NationalMember,
  type Squad,
} from '@/entities/national';
import { num2 } from '@/entities/rating';
import { DataTable, type DataColumn } from '@/shared/ui/DataTable';
import { ModalSheet } from '@/shared/ui/ModalSheet';
import { Picker } from '@/shared/ui/Picker';
import { DIVISION_LABEL, DIVISIONS, type Division } from '@/shared/lib/divisions';
import { placeholderFigure } from '@/shared/lib/figure';

export function ClearanceChip({ clearance }: { clearance: Clearance }) {
  const { status, until } = clearance;
  const text = status === 'none' ? 'Не внесён' : (status === 'ok' ? 'До ' : 'Истёк ') + dmy(until);
  const color = status === 'ok' ? 'success' : status === 'expired' ? 'danger' : 'default';
  return (
    <Chip size="sm" variant="soft" color={color} data-testid="clearance" data-status={status}>
      {text}
    </Chip>
  );
}

const SQUADS = (Object.keys(SQUAD_LABEL) as Squad[]).map((s) => ({ id: s, label: SQUAD_LABEL[s] }));
const AGE_GROUPS = (Object.keys(AGE_GROUP_LABEL) as AgeGroup[]).map((g) => ({ id: g, label: AGE_GROUP_LABEL[g] }));
const DIVISION_OPTIONS = DIVISIONS.map((d) => ({ id: d, label: DIVISION_LABEL[d] }));
export { AGE_GROUPS, SQUADS };

export function AddMemberDialog({ onAdded }: { onAdded: () => void }) {
  const state = useOverlayState();
  const [q, setQ] = useState('');
  const [found, setFound] = useState<NationalPerson[] | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [squad, setSquad] = useState<Squad>('main');
  const [ageGroup, setAgeGroup] = useState<AgeGroup>('adult');
  const [division, setDivision] = useState<Division>('main');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!state.isOpen) return;
    let live = true;
    const t = setTimeout(() => {
      fetchMemberCandidates(q)
        .then((list) => live && setFound(list))
        .catch(() => live && setFound([]));
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [q, state.isOpen]);

  async function submit() {
    if (!picked) return;
    setBusy(true);
    setError(null);
    try {
      await addMember(picked, squad, ageGroup, division);
      state.close();
      setPicked(null);
      setQ('');
      onAdded();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal state={state}>
      <Button variant="primary" size="sm" className="rounded-xl" data-testid="member-add-open">
        <Plus size={16} /> Внести в сборную
      </Button>
      <ModalSheet size="md" tall testId="member-add">
        <Modal.CloseTrigger />
        <Modal.Header>
          <Modal.Heading className="text-lg font-semibold">Внести в сборную</Modal.Heading>
        </Modal.Header>
        <Modal.Body className="flex flex-col gap-4">
          <SearchField aria-label="Поиск спортсменов" value={q} onChange={setQ}>
            <SearchField.Group className="rounded-xl">
              <SearchField.SearchIcon />
              <SearchField.Input placeholder="Фамилия или имя" data-testid="member-search" />
              <SearchField.ClearButton />
            </SearchField.Group>
          </SearchField>
          <div className="max-h-64 min-h-24 overflow-y-auto">
            {!found ? (
              <Spinner className="mx-auto my-4 block" />
            ) : (
              <ListBox
                aria-label="Спортсмены"
                selectionMode="single"
                selectedKeys={picked ? [picked] : []}
                onSelectionChange={(keys) => setPicked(([...(keys as Set<string>)][0] as string) ?? null)}
                renderEmptyState={() => <p className="py-4 text-center text-[13px] text-neutral-500">Никого не найдено</p>}
              >
                {found.map((p) => (
                  <ListBox.Item key={p.id} id={p.id} textValue={p.name} className="rounded-xl" data-testid="member-candidate" data-name={p.name}>
                    <span className="flex w-full items-center gap-2">
                      <span className="min-w-0 flex-1 truncate">{p.name}</span>
                      <span className="text-[12px] text-neutral-500">
                        {[p.birthYear, p.region].filter(Boolean).join(' · ')}
                      </span>
                      <span className="w-12 text-right text-[12px] tabular-nums">{p.rating}</span>
                    </span>
                    <ListBox.ItemIndicator />
                  </ListBox.Item>
                ))}
              </ListBox>
            )}
          </div>
          <div className="grid grid-cols-3 gap-3 max-md:grid-cols-1">
            <Picker label="Команда" showLabel value={division} options={DIVISION_OPTIONS} onChange={(k) => setDivision(k as Division)} testId="member-division" />
            <Picker label="Состав" showLabel value={squad} options={SQUADS} onChange={(k) => setSquad(k as Squad)} testId="member-squad" />
            <Picker
              label="Возрастная группа"
              showLabel
              value={ageGroup}
              options={AGE_GROUPS}
              onChange={(k) => setAgeGroup(k as AgeGroup)}
              testId="member-age-group"
            />
          </div>
          {error && <p className="m-0 text-[13px] text-red-600" data-testid="member-error">{error}</p>}
        </Modal.Body>
        <Modal.Footer>
          <Button variant="tertiary" className="rounded-xl" onPress={state.close}>
            Отмена
          </Button>
          <Button variant="primary" className="rounded-xl" isDisabled={!picked || busy} onPress={() => void submit()} data-testid="member-add-submit">
            Внести
          </Button>
        </Modal.Footer>
      </ModalSheet>
    </Modal>
  );
}

/** Заглушка фигуры — своего пола (пол неизвестен — любая), одна и та же для человека: по id. */
type Who = { id: string; person: { sex: NationalMember['person']['sex'] }; avatar?: string | null };

export function placeholderOf(m: Who) {
  return placeholderFigure(m.id, m.person.sex);
}

/** Круглый аватар члена сборной: фото или лицо заглушки своего пола на
    персиковом — в таблице состава, на доске планов, в профиле. */
export function MemberFace({ m, className = 'size-9' }: { m: Who; className?: string }) {
  return (
    <span className={'grid shrink-0 place-items-center overflow-hidden rounded-full bg-qtt-peach ' + className}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={m.avatar ?? placeholderOf(m)}
        alt=""
        loading="lazy"
        className={'size-full object-cover ' + (m.avatar ? '' : 'origin-top scale-[1.2] object-top')}
        data-testid="member-avatar"
        data-photo={m.avatar ? 'yes' : 'no'}
      />
    </span>
  );
}

/** Состав таблицей: спортсмен (с аватаром — фото или заглушка ✳ 22.11.2026), состав, группа, регион, личный тренер,
    рейтинг, план (тем, кому сервер прислал планы), допуск, ограничения.
    Отбор и поиск — у полосы над ней (`RosterBoard`), строка открывает
    профиль. */
export function RosterTable({ rows, onOpen }: { rows: NationalMember[]; onOpen: (memberId: string) => void }) {
  const showPlan = rows.some((m) => m.plan !== undefined);
  const columns: DataColumn<NationalMember>[] = [
    {
      id: 'name',
      label: 'Спортсмен',
      rowHeader: true,
      sortValue: (m) => m.person.name,
      render: (m) => (
        <span className="flex items-center gap-3">
          <MemberFace m={m} />
          <span className="font-medium">{m.person.name}</span>
        </span>
      ),
    },
    { id: 'squad', label: 'Состав', sortValue: (m) => m.squad, render: (m) => SQUAD_LABEL[m.squad] },
    { id: 'age', label: 'Группа', sortValue: (m) => m.ageGroup, render: (m) => AGE_GROUP_LABEL[m.ageGroup] },
    { id: 'division', label: 'Команда', sortValue: (m) => m.division, render: (m) => DIVISION_LABEL[m.division] },
    { id: 'region', label: 'Регион', sortValue: (m) => m.person.region, render: (m) => m.person.region || '—' },
    {
      id: 'coach',
      label: 'Личный тренер',
      sortValue: (m) => m.personalCoach?.name ?? '',
      render: (m) => m.personalCoach?.name ?? <span className="text-neutral-400">—</span>,
    },
    {
      id: 'rating',
      label: 'Рейтинг',
      align: 'right',
      descFirst: true,
      sortValue: (m) => Number(m.person.rating ?? 0),
      render: (m) => <span className="tabular-nums">{m.person.rating ? num2(Number(m.person.rating)) : '—'}</span>,
    },
    ...(showPlan
      ? [
          {
            id: 'plan',
            label: 'План',
            align: 'right' as const,
            sortValue: (m: NationalMember) => (m.plan ? m.plan.done / Math.max(m.plan.total, 1) : -1),
            render: (m: NationalMember) => (
              <span className="tabular-nums" data-testid="member-plan">
                {m.plan ? m.plan.done + ' из ' + m.plan.total + (m.plan.status === 'submitted' ? ' · ждёт' : '') : 'Нет'}
              </span>
            ),
          },
        ]
      : []),
    { id: 'clearance', label: 'Допуск', sortValue: (m) => m.clearance.status, render: (m) => <ClearanceChip clearance={m.clearance} /> },
    {
      id: 'limits',
      label: 'Ограничения',
      align: 'right',
      sortValue: (m) => m.limits,
      render: (m) => <span className={m.limits ? 'font-semibold text-amber-700' : 'text-neutral-400'}>{m.limits || '—'}</span>,
    },
  ];
  return (
    <DataTable
      ariaLabel="Состав сборной"
      testId="roster-table"
      rows={rows}
      columns={columns}
      getId={(m) => m.id}
      empty="Никого не найдено"
      defaultSort={{ column: 'name', direction: 'ascending' }}
      onRowAction={(m) => onOpen(m.id)}
      rowProps={(m) => ({ 'data-testid': 'member-table-row', 'data-name': m.person.name })}
    />
  );
}
