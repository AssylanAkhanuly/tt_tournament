'use client';

/* Сезон Евразийской лиги ✳ (19.11.2026, LEAGUE.md «Сезон») — разделы:
   «Лиги» (строки `LeagueSummary` на общей оси дат) и
   «Команды» (все команды сезона с клубом, лигой, составом и состоянием
   заявки; строка открывает заявку — `TeamDialog`; решение владельца продукта) и
   «Итоги» ✳ (30.11.2026: места, переходы, «Закрыть сезон» — `SeasonResults`). Над разделами ✳ (30.12.2026) — сезоны блоками в
   ряд; в строке вкладок слева — «Фильтры» (розыгрыш), справа — «Настройки» и «+» (сезон, лига). Без обёрток
   и полей: таблицы от края до края. Что можно — решает сервер (завершённый сезон отбивает
   правку); экран прячет «Лигу» в «+» у завершённого, чтобы не звать на отказ.
   HeroUI + Tailwind. */

import { Input, Label, TextField } from '@heroui/react';
import { CalendarDays, Plus, Trophy } from 'lucide-react';
import { useState } from 'react';

import {
  createDivision,
  GENDER_LABEL,
  type LeagueGender,
  type SeasonDetail,
  type SeasonTeam,
} from '@/entities/league';
import { SeasonSettings } from '@/features/league-season';
import { DataTable, type DataColumn } from '@/shared/ui/DataTable';
import { FormDialog } from '@/shared/ui/FormDialog';
import { ActionMenu } from '@/shared/ui/MenuSheet';
import { Picker } from '@/shared/ui/Picker';
import { TableTools } from '@/shared/ui/TableTools';
import { FLOAT_BAR, useUnderHeader } from '@/shared/ui/useUnderHeader';

import { LeagueSummary } from './LeagueSummary';
import { NewSeasonDialog, SeasonStrip } from './office/SeasonsBoard';
import { SeasonResults } from './SeasonResults';
import { TabsLine } from './TabsLine';
import { TeamStatusChip } from './team/parts';
import { TeamDialog } from './team/TeamDialog';

export type SeasonSection = 'leagues' | 'teams' | 'results';
export const SEASON_SECTIONS: { id: SeasonSection; label: string }[] = [
  { id: 'leagues', label: 'Лиги' },
  { id: 'teams', label: 'Команды' },
  // Итоги сезона и «Закрыть сезон» ✳ (30.11.2026, LEAGUE.md «Итоги сезона»).
  { id: 'results', label: 'Итоги' },
];

function NewLeagueDialog({ seasonId, onClose, onCreated }: { seasonId: string; onClose: () => void; onCreated: () => void }) {
  const [name, setName] = useState('Суперлига');
  const [gender, setGender] = useState<LeagueGender>('m');
  const [level, setLevel] = useState('1');
  return (
    <FormDialog
      title="Новая лига"
      submit="Завести"
      testId="league-create"
      ready={!!name.trim()}
      onClose={onClose}
      onSubmit={async () => {
        await createDivision({ seasonId, gender, name: name.trim(), level: Number(level) || 1 });
        onCreated();
      }}
    >
      <TextField isRequired value={name} onChange={setName}>
        <Label>Название</Label>
        <Input className="rounded-xl" data-testid="league-name" />
      </TextField>
      <Picker
        label="Розыгрыш"
        showLabel
        value={gender}
        options={(['m', 'f'] as LeagueGender[]).map((g) => ({ id: g, label: GENDER_LABEL[g] }))}
        onChange={(k) => setGender(k as LeagueGender)}
        testId="league-gender"
      />
      <TextField value={level} onChange={(v) => setLevel(v.replace(/\D/g, ''))}>
        <Label>Уровень (1 — Суперлига)</Label>
        <Input inputMode="numeric" className="rounded-xl" data-testid="league-level" />
      </TextField>
    </FormDialog>
  );
}

/** «+» — завести сезон или лигу открытого сезона ✳ (30.12.2026, просьба владельца продукта: одна кнопка с меню). */
function CreateMenu({ season, onOpenSeason, onChanged }: { season: SeasonDetail; onOpenSeason: (id: string) => void; onChanged: () => void }) {
  const [creating, setCreating] = useState<'season' | 'league' | null>(null);
  const close = () => setCreating(null);
  return (
    <>
      <ActionMenu
        variant="primary"
        size="sm"
        trigger={<Plus size={18} />}
        ariaLabel="Создать"
        title="Создать"
        testId="season-create"
        items={[
          { id: 'season', label: 'Сезон', icon: <CalendarDays size={16} />, testId: 'season-new-open', onAction: () => setCreating('season') },
          // Завершённый сезон новых лиг не принимает.
          ...(season.closed ? [] : [{ id: 'league', label: 'Лига', icon: <Trophy size={16} />, testId: 'league-create-open', onAction: () => setCreating('league') }]),
        ]}
      />
      {creating === 'season' && <NewSeasonDialog onClose={close} onCreated={onOpenSeason} />}
      {creating === 'league' && <NewLeagueDialog seasonId={season.id} onClose={close} onCreated={onChanged} />}
    </>
  );
}

const TEAM_COLUMNS: DataColumn<SeasonTeam>[] = [
  { id: 'name', label: 'Команда', rowHeader: true, sortValue: (t) => t.name, render: (t) => <span className="font-medium">{t.name}</span> },
  { id: 'club', label: 'Клуб', sortValue: (t) => t.clubName, render: (t) => t.clubName },
  { id: 'league', label: 'Лига', sortValue: (t) => t.divisionName, render: (t) => t.divisionName },
  { id: 'gender', label: 'Розыгрыш', sortValue: (t) => t.gender, render: (t) => GENDER_LABEL[t.gender] },
  { id: 'members', label: 'Игроков', align: 'right', descFirst: true, sortValue: (t) => t.members, render: (t) => t.members },
  { id: 'status', label: 'Заявка', sortValue: (t) => t.status, render: (t) => <TeamStatusChip status={t.status} /> },
];

/** «Команды» сезона: строка открывает заявку — что с ней можно, решает сервер. */
function SeasonTeams({ season, onChanged }: { season: SeasonDetail; onChanged: () => void }) {
  const [openId, setOpenId] = useState<string | null>(null);
  return (
    <>
      <DataTable
        ariaLabel="Команды сезона"
        testId="season-teams"
        rows={season.teams}
        columns={TEAM_COLUMNS}
        getId={(t) => t.id}
        empty="Команд нет"
        search={{
          placeholder: 'Команда, клуб, лига',
          testId: 'season-team-search',
          text: (t) => [t.name, t.clubName, t.divisionName].join(' '),
        }}
        defaultSort={{ column: 'league', direction: 'ascending' }}
        onRowAction={(t) => setOpenId(t.id)}
        rowProps={(t) => ({ 'data-testid': 'season-team-row', 'data-name': t.name, 'data-status': t.status })}
      />
      {openId && <TeamDialog id={openId} onClose={() => setOpenId(null)} onChanged={onChanged} />}
    </>
  );
}

const ALL = 'Все';

export function SeasonPage({
  season,
  section,
  canEdit,
  onOpenSeason,
  onOpenDivision,
  onOpenTour,
  onChanged,
}: {
  season: SeasonDetail;
  section: SeasonSection;
  /** Ведёт ли смотрящий сезоны и туры (`LeagueAccess`) ✳ 29.12.2026. */
  canEdit: boolean;
  /** Другой сезон — в том же разделе. */
  onOpenSeason: (seasonId: string) => void;
  onOpenDivision: (divisionId: string) => void;
  onOpenTour: (tourId: string) => void;
  onChanged: () => void;
}) {
  const scroller = useUnderHeader<HTMLDivElement>();
  const [gender, setGender] = useState<string>(ALL);
  const leagues = section === 'leagues';
  const filter = leagues && <TableTools place="filters" groups={[{ label: 'Розыгрыш', items: [ALL, GENDER_LABEL.m, GENDER_LABEL.f], active: gender, onPick: setGender }]} />;
  const buttons = section !== 'results' && canEdit && (
    <>
      <SeasonSettings season={season} divisions={season.divisions} onChanged={onChanged} />
      {leagues && <CreateMenu season={season} onOpenSeason={onOpenSeason} onChanged={onChanged} />}
    </>
  );
  return (
    <div className="flex h-full min-h-0 w-full flex-1 flex-col">
      <div data-float className={'flex shrink-0 items-center gap-3 px-3 pb-3 max-lg:flex-col max-lg:items-stretch max-md:pt-3 ' + FLOAT_BAR}>
        <SeasonStrip id={season.id} onOpen={onOpenSeason} />
        <TabsLine left={filter} right={buttons} />
      </div>
      {leagues ? (
        <div ref={scroller} data-under-footer className="min-h-0 flex-1 overflow-y-auto px-3 pb-3 max-md:pb-28">
          <LeagueSummary leagues={season.divisions.filter((d) => gender === ALL || GENDER_LABEL[d.gender] === gender)} closed={season.closed} onOpenLeague={onOpenDivision} onOpenTour={onOpenTour} />
        </div>
      ) : section === 'results' ? (
        <SeasonResults seasonId={season.id} canEdit={canEdit} onChanged={onChanged} />
      ) : (
        <SeasonTeams season={season} onChanged={onChanged} />
      )}
    </div>
  );
}
