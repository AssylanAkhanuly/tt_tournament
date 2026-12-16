'use client';

/* Кабинет председателя судейской коллегии региона ✳ (30.11.2026, роль 15; flows/15 Э15.1–Э15.3): `/region-referees`.

   - «Судьи региона» (Э15.1) — счётчики и таблица судей своего региона (регион учёта судьи); строка —
     карточка судьи (Э15.2: та же, что видят председатель ГСК и сам судья — `RefereeProfile`);
   - «Наряды» (Э15.3) — турниры региона: региональный старт до начала председатель собирает сам
     («Добавить судью», «Снять»), у остальных видит только своих судей в наряде.
   Регионов у председателя несколько — выбор над таблицей (`?region=`). Категория — из реестра судей
   (REFEREES.md). Чего нет: срока аттестации и рейтинга судей, «Пригласить судью», начислений (Э15.4) — ACCESS.md
   «Чего ещё нет». */

import { Chip, Spinner } from '@heroui/react';
import { ClipboardList, Gavel } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import type { ReactNode } from 'react';

import {
  fetchRegionReferees, fetchRegionTournaments, type RegionReferee, type RegionTournament,
} from '@/entities/regional';
import { ROLE_REGIONAL_REFEREE_CHAIR } from '@/entities/session';
import { LEVEL_LABEL, STATUS_LABEL, type TournamentLevel, type TournamentStatus } from '@/entities/tournament';
import { AddToBrigadeDialog, RemoveFromBrigade } from '@/features/regional-brigade';
import { EmptyBox, useNarrow } from '@/shared/kit/app';
import { useLoad } from '@/shared/lib/useLoad';
import { DataTable, type DataColumn } from '@/shared/ui/DataTable';
import { PersonAvatar } from '@/shared/ui/PersonAvatar';
import { Picker } from '@/shared/ui/Picker';
import { Panel, StatTile, StatTiles } from '@/shared/ui/StatTile';
import { RoleShell, type RoleNavItem } from '@/views/workspace';
import { RefereeProfile } from '@/widgets/national';

const BASE = '/region-referees';

const NAV: RoleNavItem[] = [
  { label: 'Судьи региона', href: BASE, icon: <Gavel size={16} />, short: 'Судьи' },
  { label: 'Наряды', href: BASE + '/brigades', icon: <ClipboardList size={16} /> },
];

function RegionShell({ active, back, title, children }: { active: string; back?: { label: string; onPress: () => void }; title?: string; children: ReactNode }) {
  return (
    <RoleShell kind={ROLE_REGIONAL_REFEREE_CHAIR} title="Председатель коллегии региона" nav={NAV} active={active} home={BASE} back={back} pageTitle={title} bleed>
      {children}
    </RoleShell>
  );
}

/** Регион из адреса и его смена — общая у обоих разделов. */
function useRegion() {
  const params = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const asked = params.get('region');
  return { asked, pick: (region: string) => router.replace(path + '?region=' + encodeURIComponent(region), { scroll: false }) };
}

function RegionPicker({ regions, region, onPick }: { regions: string[]; region: string; onPick: (r: string) => void }) {
  if (regions.length < 2) return null;
  return (
    <Picker label="Регион" value={region} options={regions.map((r) => ({ id: r, label: r }))} onChange={onPick} className="w-64 max-w-full" testId="region-pick" />
  );
}

const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('ru-RU') : '—');

const COLUMNS: DataColumn<RegionReferee>[] = [
  {
    id: 'name',
    label: 'Судья',
    rowHeader: true,
    sortValue: (r) => r.name,
    render: (r) => (
      <span className="flex items-center gap-3">
        <PersonAvatar name={r.name} src={r.avatar} id={r.id} />
        <span className="flex min-w-0 flex-col">
          <span className="truncate">{r.name}</span>
          <span className="truncate text-[12px] text-neutral-500">{[r.phone, r.email].filter(Boolean).join(' · ')}</span>
        </span>
      </span>
    ),
  },
  {
    id: 'category',
    label: 'Категория',
    sortValue: (r) => r.category,
    render: (r) => (r.category ? r.category : <span className="text-neutral-500">ждёт подтверждения</span>),
  },
  { id: 'tournaments', label: 'Турниров', align: 'right', descFirst: true, sortValue: (r) => r.tournaments, render: (r) => r.tournaments },
  { id: 'chief', label: 'Главным судьёй', align: 'right', descFirst: true, sortValue: (r) => r.asChief, render: (r) => r.asChief },
  {
    id: 'current',
    label: 'В наряде',
    sortValue: (r) => r.current?.tournament.startsAt ?? null,
    render: (r) =>
      r.current ? (
        <span className="flex min-w-0 flex-col" data-testid="referee-current">
          <span className="truncate">{r.current.tournament.name}</span>
          <span className="text-[12px] text-neutral-500">
            {r.current.positionLabel} · {r.current.tournament.status === 'in_progress' ? 'идёт' : day(r.current.tournament.startsAt)}
          </span>
        </span>
      ) : (
        <span className="text-neutral-400">—</span>
      ),
  },
  { id: 'last', label: 'Последний турнир', sortValue: (r) => r.last?.startsAt ?? null, render: (r) => (r.last ? day(r.last.startsAt) : '—') },
];

const PHONE_COLUMNS = [COLUMNS[0], COLUMNS[4]];

export function RegionRefereesView() {
  const router = useRouter();
  const narrow = useNarrow();
  const { asked, pick } = useRegion();
  const data = useLoad(() => fetchRegionReferees(asked), asked ?? '');
  const d = data.data;
  return (
    <RegionShell active="Судьи региона">
      {data.error ? (
        <div className="p-6"><EmptyBox title="Судьи не загрузились" text={data.error} /></div>
      ) : !d ? (
        <Spinner className="m-auto self-center" />
      ) : (
        <div className="flex h-full min-h-0 flex-col" data-testid="region-referees" data-region={d.region}>
          <div className="shrink-0 p-4 pb-0">
            <StatTiles>
              <StatTile label="Судей в регионе" value={d.counts.total} testId="region-count-total" />
              <StatTile label="В наряде идущего турнира" value={d.counts.active} testId="region-count-active" />
              <StatTile label="Назначены на предстоящие" value={d.counts.upcoming} testId="region-count-upcoming" />
              <StatTile label="Регион" value={<span className="text-[16px]">{d.region}</span>} testId="region-name" />
            </StatTiles>
          </div>
          <div className="min-h-0 flex-1">
            <DataTable
              ariaLabel="Судьи региона"
              testId="region-referees-table"
              rows={d.referees}
              columns={narrow ? PHONE_COLUMNS : COLUMNS}
              getId={(r) => r.id}
              search={{ placeholder: 'Фамилия, имя, почта или телефон', text: (r) => [r.name, r.email, r.phone].join(' '), testId: 'region-referees-search' }}
              actions={<RegionPicker regions={d.regions} region={d.region} onPick={pick} />}
              empty="В регионе пока нет судей"
              onRowAction={(r) => router.push(BASE + '/referees/' + r.id)}
              rowProps={(r) => ({ 'data-testid': 'region-referee', 'data-name': r.name })}
            />
          </div>
        </div>
      )}
    </RegionShell>
  );
}

export function RegionRefereeCardView({ id }: { id: string }) {
  const router = useRouter();
  return (
    <RegionShell active="Судьи региона" back={{ label: 'Судьи региона', onPress: () => router.push(BASE) }} title="Судья">
      <RefereeProfile
        userId={id}
        tournamentHref={(t) => '/competitions/' + t}
        fallback={<div className="p-6"><EmptyBox title="Карточки нет" text="Это не судья вашего региона." /></div>}
      />
    </RegionShell>
  );
}

// ── Наряды (Э15.3) ───────────────────────────────────────────────────

function BrigadeCard({ t, referees, onChanged }: { t: RegionTournament; referees: RegionReferee[]; onChanged: () => void }) {
  const dates = [day(t.startsAt), t.endsAt && t.endsAt !== t.startsAt?.slice(0, 10) ? day(t.endsAt) : null].filter(Boolean).join(' — ');
  return (
    <section
      className={'flex min-w-0 flex-col rounded-xl border bg-white ' + (t.editable ? 'border-neutral-200' : 'border-neutral-200/70 bg-neutral-50')}
      data-testid="region-brigade"
      data-name={t.name}
      data-editable={t.editable ? 'true' : 'false'}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 px-4 py-3">
        <div className="flex min-w-0 flex-col">
          <span className={'truncate text-[14px] font-semibold ' + (t.editable ? 'text-neutral-900' : 'text-neutral-600')}>{t.name}</span>
          <span className="text-[12px] text-neutral-500">
            {dates}{t.city ? ' · ' + t.city : ''} · {LEVEL_LABEL[t.level as TournamentLevel] ?? t.level}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Chip size="sm" variant="soft">{STATUS_LABEL[t.status as TournamentStatus] ?? t.status}</Chip>
          {t.editable && <AddToBrigadeDialog tournamentId={t.id} referees={referees} brigade={t.brigade} onAdded={onChanged} />}
        </div>
      </div>
      {t.brigade.length ? (
        <ul className="m-0 flex list-none flex-col p-0">
          {t.brigade.map((b) => (
            <li key={b.id} className="flex items-center gap-3 border-b border-neutral-100 px-4 py-2 last:border-b-0" data-testid="brigade-member" data-name={b.name}>
              <PersonAvatar name={b.name} src={b.avatar} id={b.id} />
              <span className="min-w-0 flex-1 truncate text-[13px]">{b.name}</span>
              <span className="shrink-0 text-[12px] text-neutral-500">{b.positionLabel}</span>
              {t.editable && <RemoveFromBrigade tournamentId={t.id} member={b} onRemoved={onChanged} />}
            </li>
          ))}
        </ul>
      ) : (
        <p className="m-0 px-4 py-4 text-[13px] text-neutral-500">{t.editable ? 'Наряд пуст' : 'Судей региона в наряде нет'}</p>
      )}
    </section>
  );
}

export function RegionBrigadesView() {
  const { asked, pick } = useRegion();
  const data = useLoad(async () => {
    const [list, people] = await Promise.all([fetchRegionTournaments(asked), fetchRegionReferees(asked)]);
    return { ...list, referees: people.referees };
  }, asked ?? '');
  const d = data.data;
  const own = d?.tournaments.filter((t) => t.level === 'region') ?? [];
  const others = d?.tournaments.filter((t) => t.level !== 'region') ?? [];
  return (
    <RegionShell active="Наряды">
      {data.error ? (
        <div className="p-6"><EmptyBox title="Наряды не загрузились" text={data.error} /></div>
      ) : !d ? (
        <Spinner className="m-auto self-center" />
      ) : (
        <div className="h-full overflow-y-auto bg-neutral-100 md:bg-transparent" data-testid="region-brigades">
          <div className="flex flex-col gap-4 p-4">
            {d.regions.length > 1 && <RegionPicker regions={d.regions} region={d.region} onPick={pick} />}
            {!d.tournaments.length && <EmptyBox title="Турниров в регионе нет" text={d.region} />}
            {own.length > 0 && (
              <Panel title="Региональные старты" testId="region-own">
                <div className="flex flex-col gap-3 p-3">
                  {own.map((t) => <BrigadeCard key={t.id} t={t} referees={d.referees} onChanged={data.reload} />)}
                </div>
              </Panel>
            )}
            {others.length > 0 && (
              <Panel title="Республиканские старты в регионе" testId="region-others">
                <div className="flex flex-col gap-3 p-3">
                  {others.map((t) => <BrigadeCard key={t.id} t={t} referees={d.referees} onChanged={data.reload} />)}
                </div>
              </Panel>
            )}
          </div>
        </div>
      )}
    </RegionShell>
  );
}
