'use client';

/* «Заявки» и «Взносы» Оргкомитета ЕЛНТ ✳ (29.12.2026, LEAGUE.md «Роли Лиги») — одни и те же поданные заявки сезона: в «Заявках»
   — состав и общее состояние, во «Взносах» — чеки и суммы. Чужие лиги администратору лиги сервер не отдаёт. Строка
   открывает команду окном; что с ней можно, решает сервер. HeroUI + Tailwind. */

import { Button, Spinner } from '@heroui/react';
import { Download } from 'lucide-react';
import { useState } from 'react';

import {
  applicationsFileUrl, dayOf, fetchApplications, fetchLeagueAccess, GENDER_LABEL, money, PAYMENT_LABEL, TEAM_STATUS_LABEL, useLoad, placeOf, type Application,
} from '@/entities/league';
import { useNarrow } from '@/shared/kit/app';
import { DataTable, type DataColumn } from '@/shared/ui/DataTable';
import { Picker } from '@/shared/ui/Picker';
import { StatTile } from '@/shared/ui/StatTile';
import { TableTools } from '@/shared/ui/TableTools';

import { PaymentChip, SquadChip, TeamStatusChip } from '../team/parts';
import { TeamDialog } from '../team/TeamDialog';

const ALL = 'Все';
const league = (a: Application) => `${a.division} · ${GENDER_LABEL[a.gender].toLowerCase()}`;

const NAME: DataColumn<Application> = {
  id: 'name',
  label: 'Команда',
  rowHeader: true,
  sortValue: (a) => a.name,
  render: (a) => (
    <span className="block leading-tight">
      <span className="block font-medium">{a.name}</span>
      {(placeOf(a) || a.club) && <span className="block text-[12px] text-neutral-500">{[placeOf(a), a.club].filter(Boolean).join(' · ')}</span>}
    </span>
  ),
};
const LEAGUE: DataColumn<Application> = { id: 'league', label: 'Лига', sortValue: league, render: league };
const OWNER: DataColumn<Application> = { id: 'owner', label: 'Представитель', sortValue: (a) => a.owner, render: (a) => a.owner || '—' };
const STATUS: DataColumn<Application> = { id: 'status', label: 'Заявка', sortValue: (a) => a.status, render: (a) => <TeamStatusChip status={a.status} /> };
const PAYMENT: DataColumn<Application> = { id: 'payment', label: 'Взнос', sortValue: (a) => a.payment?.status ?? null, render: (a) => (a.payment ? <PaymentChip status={a.payment.status} /> : '—') };

const COLUMNS: Record<'applications' | 'payments', DataColumn<Application>[]> = {
  applications: [
    NAME,
    LEAGUE,
    OWNER,
    { id: 'members', label: 'Игроков', align: 'right', sortValue: (a) => a.members, render: (a) => (a.unchecked ? `${a.members} · новых ${a.unchecked}` : a.members) },
    { id: 'submitted', label: 'Подана', sortValue: (a) => a.submittedAt, render: (a) => dayOf(a.submittedAt) || '—' },
    PAYMENT,
    { id: 'squad', label: 'Состав', sortValue: (a) => (a.squadOk ? 1 : 0), render: (a) => <SquadChip ok={a.squadOk} /> },
    STATUS,
  ],
  payments: [
    NAME,
    LEAGUE,
    OWNER,
    { id: 'fee', label: 'Взнос лиги', align: 'right', sortValue: (a) => (a.payment?.fee ? Number(a.payment.fee) : null), render: (a) => money(a.payment?.fee ?? null) },
    { id: 'amount', label: 'Оплачено', align: 'right', sortValue: (a) => (a.payment?.amount ? Number(a.payment.amount) : null), render: (a) => money(a.payment?.amount ?? null) },
    { id: 'paidAt', label: 'Проверен', sortValue: (a) => a.payment?.at ?? null, render: (a) => dayOf(a.payment?.at ?? null) || '—' },
    { ...PAYMENT, label: 'Чек' },
    STATUS,
  ],
};

export function ApplicationsBoard({ kind }: { kind: 'applications' | 'payments' }) {
  const access = useLoad(fetchLeagueAccess, 'league-access');
  const [picked, setPicked] = useState('');
  const seasons = access.data?.seasons ?? [];
  const season = picked || (seasons.find((s) => !s.closed) ?? seasons[0])?.id || '';
  const list = useLoad(() => (season ? fetchApplications(season) : Promise.resolve([])), season);
  const [division, setDivision] = useState(ALL);
  const [state, setState] = useState(ALL);
  const [open, setOpen] = useState<string | null>(null);
  const narrow = useNarrow();
  if (!access.data) return access.error ? <p className="p-6 text-[13px] text-red-600">{access.error}</p> : <Spinner className="m-auto self-center" />;

  const all = (list.data ?? []).filter((a) => kind === 'applications' || (a.payment && a.payment.status !== 'free'));
  const label = (a: Application) => (kind === 'applications' ? TEAM_STATUS_LABEL[a.status] : PAYMENT_LABEL[a.payment!.status]);
  const rows = all.filter((a) => (division === ALL || league(a) === division) && (state === ALL || label(a) === state));
  const states = kind === 'applications' ? [TEAM_STATUS_LABEL.submitted, TEAM_STATUS_LABEL.accepted, TEAM_STATUS_LABEL.rejected] : [PAYMENT_LABEL.review, PAYMENT_LABEL.confirmed, PAYMENT_LABEL.returned, PAYMENT_LABEL.none];
  // Наблюдателю и главному судье взнос не показан — и столбца нет.
  const columns = COLUMNS[kind].filter((c) => (narrow ? c.id === 'name' || c.id === (kind === 'payments' ? 'payment' : 'status') : c.id !== 'payment' || access.data!.sections.payments));
  const count = (name: string) => all.filter((a) => label(a) === name).length;
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="grid grid-cols-2 gap-3 border-b border-neutral-200 p-4 lg:grid-cols-4" data-testid="league-totals">
        {states.map((s) => (
          <StatTile key={s} label={s} value={count(s)} />
        ))}
        {kind === 'applications' && <StatTile label="Всего" value={all.length} />}
      </div>
      <div className="min-h-0 flex-1">
        <DataTable
          key={kind}
          ariaLabel={kind === 'applications' ? 'Заявки команд' : 'Взносы команд'}
          testId={'league-' + kind}
          rows={rows}
          columns={columns}
          getId={(a) => a.id}
          loading={!list.data && !list.error}
          error={list.error}
          empty="Заявок нет"
          search={{ placeholder: 'Команда, представитель', testId: 'applications-search', text: (a) => [a.name, a.owner, a.club, a.country, a.city].join(' ') }}
          filters={
            <span className="inline-flex flex-wrap items-center gap-2">
              {!narrow && seasons.length > 0 && <Picker label="Сезон" value={season} options={seasons.map((s) => ({ id: s.id, label: s.name }))} onChange={setPicked} className="w-52" testId="applications-season" />}
              <TableTools
                place="filters"
                groups={[
                  // На телефоне сезон — в той же панели: списку рядом с поиском места нет.
                  ...(narrow && seasons.length > 1 ? [{ label: 'Сезон', items: seasons.map((s) => s.name), active: seasons.find((s) => s.id === season)?.name ?? '', onPick: (n: string) => setPicked(seasons.find((s) => s.name === n)?.id ?? '') }] : []),
                  { label: 'Лига', items: [ALL, ...new Set(all.map(league))], active: division, onPick: setDivision },
                  { label: kind === 'applications' ? 'Заявка' : 'Чек', items: [ALL, ...states], active: state, onPick: setState },
                ]}
              />
            </span>
          }
          actions={narrow ? undefined : (
            <Button size="sm" variant="outline" className="rounded-xl" isDisabled={!all.length} onPress={() => window.open(applicationsFileUrl(season), '_self')} data-testid="applications-export">
              <Download size={16} /> Выгрузить
            </Button>
          )}
          onRowAction={(a) => setOpen(a.id)}
          rowProps={(a) => ({ 'data-testid': 'application-row', 'data-name': a.name, 'data-status': a.status, 'data-payment': a.payment?.status ?? '' })}
        />
      </div>
      {open && <TeamDialog id={open} onClose={() => setOpen(null)} onChanged={list.reload} />}
    </div>
  );
}
