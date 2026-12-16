'use client';

/* Кабинет менеджеров-наблюдателей ✳ (30.11.2026, роли 3–4; flows/03-04 Э3.1, Э3.2): `/manager`.
   Обе роли в одном кабинете — меню у них одно (Э3.2: «то же, что у администратора, без недоступных
   разделов»), различие флоу — в разделах, которых пока нет (заседания у роли 3, подписки у роли 4).

   - «Обзор» (Э3.1) — счётчики и списки «Сегодня идут» и «Ближайшие старты» из календаря;
   - «Календарь» (Э3.2) — тот же `TournamentBoard`, без «Нового турнира»; турнир — те же вкладки, что у
     бригады турнира, **только смотреть** (`readOnly`): сведения, спортсмены, судьи с заявками, расписание,
     столы. Кнопок записи нет — и сервер их не примет (право на чтение у наблюдателей отдельное);
   - «Рейтинг» — рейтинг-лист на чтение.
   Чего нет: «Требует внимания» (какие разделы панели менеджерам недоступны, совещание не назвало), взносы
   (QUESTIONS 6.x), подписки (Э3.3), заседания и протоколы (Э3.4) — ACCESS.md «Чего ещё нет». */

import { Chip, Spinner } from '@heroui/react';
import { BarChart3, CalendarDays, LayoutDashboard } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { ROLE_COMPETITIONS_MANAGER, ROLE_SPORTS_MANAGER, useSession } from '@/entities/session';
import { STATUS_LABEL, tournamentHref, useTournaments, type TournamentSummary } from '@/entities/tournament';
import { EmptyBox } from '@/shared/kit/app';
import { Panel, StatTile, StatTiles } from '@/shared/ui/StatTile';
import { RatingListView } from '@/views/rating';
import { RoleShell, type RoleNavItem } from '@/views/workspace';
import type { ShellSubItem } from '@/widgets/app-shell';
import { BrigadeDesk, boardViews, TournamentBoard, useBoardView, useTournamentPage, type TournamentSectionId } from '@/widgets/tournament-board';

const BASE = '/manager';
const KINDS = [ROLE_SPORTS_MANAGER, ROLE_COMPETITIONS_MANAGER];

/** Разделы кабинета. Новый раздел — строка здесь. */
const NAV: RoleNavItem[] = [
  { label: 'Обзор', href: BASE, icon: <LayoutDashboard size={16} /> },
  { label: 'Календарь', href: BASE + '/calendar', icon: <CalendarDays size={16} /> },
  { label: 'Рейтинг', href: BASE + '/rating', icon: <BarChart3 size={16} /> },
];

function ManagerShell({ active, sub, sections, section, children }: {
  active: string;
  sub?: ShellSubItem[];
  sections?: RoleNavItem[];
  section?: string;
  children: ReactNode;
}) {
  const { hasRole } = useSession();
  const title = hasRole(ROLE_SPORTS_MANAGER) ? 'Менеджер по спортивной работе' : 'Менеджер по соревнованиям';
  return (
    <RoleShell kind={KINDS} title={title} nav={NAV} active={active} sub={sub} sections={sections} section={section} home={BASE} bleed>
      {children}
    </RoleShell>
  );
}

// ── Обзор (Э3.1) ─────────────────────────────────────────────────────

const DAY = 24 * 3600 * 1000;
const SOON_DAYS = 30; // «ближайшие» — 30 дней вперёд ✳ (значение наше)

const dayOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
const endOf = (t: TournamentSummary) => (t.endsAt ? new Date(t.endsAt + 'T00:00:00').getTime() : t.startsAt ? dayOf(t.startsAt) : null);

/** Идёт сегодня: начался не позже сегодня и не кончился, не отменён и не завершён. */
const isToday = (t: TournamentSummary, today: number) =>
  t.status !== 'cancelled' && t.status !== 'finished' && !!t.startsAt && dayOf(t.startsAt) <= today && (endOf(t) ?? 0) >= today;
const isSoon = (t: TournamentSummary, today: number) =>
  t.status === 'open' && !!t.startsAt && dayOf(t.startsAt) > today && dayOf(t.startsAt) <= today + SOON_DAYS * DAY;

const short = (d: Date | null) => (d ? d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }).replace('.', '') : 'Без даты');

function TournamentList({ title, rows, empty, testId }: { title: string; rows: TournamentSummary[]; empty: string; testId: string }) {
  return (
    <Panel title={title} testId={testId}>
      {rows.length ? (
        <ul className="m-0 flex list-none flex-col p-0">
          {rows.map((t) => (
            <li key={t.id} className="border-b border-neutral-100 last:border-b-0">
              <Link
                href={tournamentHref('manager', t.id, 'info')}
                className="flex items-center gap-3 px-4 py-3 text-[13px] text-neutral-900 no-underline hover:bg-neutral-50"
                data-testid="overview-tournament"
                data-name={t.name}
              >
                <span className="w-16 shrink-0 text-neutral-500 tabular-nums">{short(t.startsAt)}</span>
                <span className="min-w-0 flex-1 truncate font-medium">{t.name}</span>
                <span className="hidden shrink-0 text-neutral-500 sm:inline">{t.city || t.region}</span>
                <Chip size="sm" variant="soft">{STATUS_LABEL[t.status]}</Chip>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="m-0 px-4 py-6 text-[13px] text-neutral-500">{empty}</p>
      )}
    </Panel>
  );
}

export function ManagerOverviewView() {
  const all = useTournaments();
  const today = dayOf(new Date());
  const list = all.data ?? [];
  const year = new Date().getFullYear();
  const season = list.filter((t) => t.startsAt?.getFullYear() === year);
  const running = list.filter((t) => isToday(t, today));
  const soon = list.filter((t) => isSoon(t, today)).sort((a, b) => a.startsAt!.getTime() - b.startsAt!.getTime());
  return (
    <ManagerShell active="Обзор">
      {all.error ? (
        <div className="p-6"><EmptyBox title="Календарь не загрузился" text={all.error} /></div>
      ) : !all.data ? (
        <Spinner className="m-auto self-center" />
      ) : (
        <div className="h-full overflow-y-auto bg-neutral-100 md:bg-transparent" data-testid="manager-overview">
          <div className="flex flex-col gap-4 p-4">
            <StatTiles>
              <StatTile label={'Турниров в ' + year} value={season.length} testId="overview-season" />
              <StatTile label="Идут сегодня" value={running.length} testId="overview-today" />
              <StatTile label={'Старт в ближайшие ' + SOON_DAYS + ' дней'} value={soon.length} testId="overview-soon" />
              <StatTile label="Приём заявок открыт" value={list.filter((t) => t.playerRecruitment.active).length} testId="overview-recruiting" />
            </StatTiles>
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              <TournamentList title="Сегодня идут" rows={running} empty="Сегодня турниров нет" testId="overview-running" />
              <TournamentList title="Ближайшие старты" rows={soon} empty="Ближайших стартов нет" testId="overview-upcoming" />
            </div>
          </div>
        </div>
      )}
    </ManagerShell>
  );
}

// ── Календарь и турнир (Э3.2) ────────────────────────────────────────

export function ManagerCalendarView() {
  return (
    <ManagerShell active="Календарь" sub={boardViews(BASE + '/calendar', useBoardView())}>
      <TournamentBoard detailsPath={(id) => tournamentHref('manager', id)} canCreate={false} />
    </ManagerShell>
  );
}

const SECTIONS: TournamentSectionId[] = ['info', 'players', 'referees', 'schedule', 'tables'];

export function ManagerTournamentView({ id, section }: { id: string; section: TournamentSectionId }) {
  // Только смотреть: `readOnly` снимает правку состава, `observe` оставляет «Судьям» заявки — на чтение.
  const page = useTournamentPage({ id, section, cabinet: 'manager', back: BASE + '/calendar', sections: SECTIONS, recruitment: false, readOnly: true, observe: true });
  return (
    <ManagerShell active="Календарь" sections={page.nav} section={page.active}>
      {section === 'info' ? <BrigadeDesk id={id} /> : page.body}
    </ManagerShell>
  );
}

// ── Рейтинг ──────────────────────────────────────────────────────────

export function ManagerRatingView() {
  return <RatingListView shell={(children) => <ManagerShell active="Рейтинг">{children}</ManagerShell>} />;
}
