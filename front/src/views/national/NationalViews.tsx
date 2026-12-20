'use client';

/* Кабинеты национальной команды ✳ (19.11.2026, NATIONAL.md) — один набор
   экранов на все роли сборной; кабинет задаёт адрес, роли, меню и можно ли
   вносить в состав:

   - `/national` — тренерский штаб: главный тренер (11), консультант (19 —
     полная копия), тренер сборной (20 — видит свою возрастную группу);
     разделы «Состав сборной», «Планы подготовки» (календарь подготовки и
     рапорты из меню убраны 22.11.2026, решение владельца продукта);
   - `/personal-coach` — личный тренер: «Мои спортсмены», «Планы подготовки»;
   - `/doctor` — врач сборной (21); `/psychologist` — психолог (22).

   Карточка члена сборной — `<кабинет>/members/<id>[/<раздел>]` ✳ (22.11.2026,
   решение владельца продукта): сайдбар остаётся меню кабинета, имя — заголовком.
   Без раздела в адресе — профиль (`MemberProfile`); разделы, что сервер открыл
   этому человеку (`member.access`) — «План подготовки», «Медкарта», «История»,
   «Спортивная карточка», — открываются ссылками из блоков профиля, вкладок нет;
   в разделе — «← Профиль» (меню туда не ведёт). Знак в шапке ведёт к составу. */

import { Spinner } from '@heroui/react';
import { Brain, ClipboardList, FileText, Gauge, GanttChart, HeartPulse, History, Info, ListChecks, ShieldCheck, Swords, TrendingUp, UserRound, Users } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import type { ReactNode } from 'react';

import { fetchMember, fetchNationalMe, useLoad, type NationalMember } from '@/entities/national';
import {
  ROLE_NATIONAL_CONSULTANT,
  ROLE_NATIONAL_DOCTOR,
  ROLE_NATIONAL_HEAD_COACH,
  ROLE_NATIONAL_PSYCHOLOGIST,
  ROLE_NATIONAL_TEAM_COACH,
  ROLE_PERSONAL_COACH,
  ROLE_PLAYER,
  useSession,
  workspacesOf,
} from '@/entities/session';
import { RoleShell, type RoleNavItem } from '@/views/workspace';
import { MENU_PATH } from '@/views/workspace';

import { RegistrationNotice } from '@/features/player-registration';

import { PlayerAccountBanner, PlayerAccountStats, PlayerAvatarEdit, PlayerProfileLinks, PlayerProfileMenu, playerMenuShell } from './playerAccount';
import { EditDataLink, PLAYER_NAV, PLAYER_PROFILE } from './playerNav';
import {
  HistoryTable,
  MedicalCardView,
  MemberProfile,
  PlanBoard,
  PlansTimeline,
  RosterBoard,
  SportCard,
  SIDE_TABS,
  UmoExamPanel,
  UmoExamsPanel,
  type ProfilePart,
  type SideTab,
} from '@/widgets/national';

export type CabinetKey = 'national' | 'personal' | 'doctor' | 'psychologist' | 'player';
/** Разделы карточки; `rating` · `points` · `h2h` · `facts` — блоки профиля своими страницами ✳ (13.12.2026, `ProfilePart`). */
export type MemberSection = 'profile' | 'plan' | 'medical' | 'history' | 'sport' | ProfilePart;

type Cabinet = {
  base: string;
  kinds: string[];
  nav: RoleNavItem[];
  roster: string;
  canAdd: boolean;
  profileHref?: string;
  /** Голова «Меню» на телефоне: цифры, баннер, смена фото — у кабинета спортсмена та же, что в `PlayerShell`. */
  account?: { stats: ReactNode; banner: ReactNode; avatar: ReactNode; links: ReactNode; menu: ReactNode; notice: ReactNode };
};

const CABINETS: Record<CabinetKey, Cabinet> = {
  national: {
    base: '/national',
    kinds: [ROLE_NATIONAL_HEAD_COACH, ROLE_NATIONAL_CONSULTANT, ROLE_NATIONAL_TEAM_COACH],
    roster: 'Состав сборной',
    canAdd: true,
    nav: [
      { label: 'Состав сборной', href: '/national', icon: <Users size={16} />, group: 'Сборная' },
      // Доска планов всех спортсменов ✳ (21.11.2026, образец Visitly).
      { label: 'Планы подготовки', href: '/national/plans', icon: <GanttChart size={16} />, group: 'Сборная' },
    ],
  },
  personal: {
    base: '/personal-coach',
    kinds: [ROLE_PERSONAL_COACH],
    roster: 'Мои спортсмены',
    canAdd: false,
    nav: [
      { label: 'Мои спортсмены', href: '/personal-coach', icon: <Users size={16} /> },
      { label: 'Планы подготовки', href: '/personal-coach/plans', icon: <GanttChart size={16} /> },
    ],
  },
  doctor: {
    base: '/doctor',
    kinds: [ROLE_NATIONAL_DOCTOR],
    roster: 'Состав сборной',
    canAdd: false,
    nav: [{ label: 'Состав сборной', href: '/doctor', icon: <Users size={16} /> }],
  },
  // Кабинет спортсмена: член сборной смотрит свою карточку ✳ (22.11.2026).
  player: {
    base: '/player',
    kinds: [ROLE_PLAYER],
    roster: 'Мой профиль',
    canAdd: false,
    nav: PLAYER_NAV,
    profileHref: PLAYER_PROFILE,
    account: { stats: <PlayerAccountStats />, banner: <PlayerAccountBanner />, avatar: <PlayerAvatarEdit />, links: <PlayerProfileLinks />, menu: <PlayerProfileMenu />, notice: <RegistrationNotice /> },
  },
  psychologist: {
    base: '/psychologist',
    kinds: [ROLE_NATIONAL_PSYCHOLOGIST],
    roster: 'Состав сборной',
    canAdd: false,
    nav: [{ label: 'Состав сборной', href: '/psychologist', icon: <Users size={16} /> }],
  },
};

const SECTIONS: { id: MemberSection; label: string; icon: ReactNode; open: (m: NationalMember) => boolean }[] = [
  { id: 'profile', label: 'Профиль', icon: <UserRound size={16} />, open: () => true },
  { id: 'plan', label: 'План подготовки', icon: <ClipboardList size={16} />, open: (m) => m.access.plans },
  { id: 'medical', label: 'Медкарта', icon: <HeartPulse size={16} />, open: (m) => m.access.medical !== null },
  { id: 'history', label: 'История', icon: <History size={16} />, open: (m) => m.access.plans },
  { id: 'sport', label: 'Спортивная карточка', icon: <Brain size={16} />, open: (m) => m.access.sport },
  { id: 'rating', label: 'Рейтинг', icon: <TrendingUp size={16} />, open: () => true },
  { id: 'points', label: 'Пункты подготовки', icon: <ListChecks size={16} />, open: (m) => m.access.plans },
  { id: 'h2h', label: 'Личные встречи', icon: <Swords size={16} />, open: () => true },
  { id: 'facts', label: 'Сведения', icon: <Info size={16} />, open: () => true },
];

const PROFILE_PARTS: MemberSection[] = ['rating', 'points', 'h2h', 'facts'];
const isPart = (s: MemberSection): s is ProfilePart => PROFILE_PARTS.includes(s);

function Shell({ cabinet, active, home, sections, section, pageTitle, back, canvas, children }: {
  cabinet: Cabinet;
  active: string;
  home?: string;
  sections?: RoleNavItem[];
  section?: string;
  pageTitle?: string;
  back?: { label: string; onPress: () => void };
  canvas?: boolean;
  children: ReactNode;
}) {
  const { user } = useSession();
  // Первая строка меню человека — его роль из тех, что пускают в кабинет.
  const title = workspacesOf(user).find((w) => cabinet.kinds.includes(w.kind))?.title ?? '';
  useTranslation();
  return (
    <RoleShell
      kind={cabinet.kinds}
      title={title}
      // У кабинета спортсмена — подписи вкладок на выбранном языке (`playerMenuShell`).
      nav={cabinet.account ? playerMenuShell().nav : cabinet.nav}
      home={home}
      active={active}
      sections={sections}
      section={section}
      pageTitle={pageTitle}
      back={back}
      profileHref={cabinet.profileHref}
      account={cabinet.account?.stats}
      accountBanner={cabinet.account?.banner}
      accountAvatar={cabinet.account?.avatar}
      accountLinks={cabinet.account?.links}
      accountMenu={cabinet.account?.menu}
      notice={cabinet.account?.notice}
      bleed
      canvas={canvas}
    >
      {children}
    </RoleShell>
  );
}

export function NationalRosterView({ cabinet: key }: { cabinet: CabinetKey }) {
  const router = useRouter();
  const cabinet = CABINETS[key];
  // «Внести в сборную» — главному тренеру и консультанту, не тренеру сборной.
  const me = useLoad(fetchNationalMe, 'me');
  return (
    <Shell cabinet={cabinet} active={cabinet.roster}>
      <RosterBoard canEdit={cabinet.canAdd && !!me.data?.headStaff} onOpen={(id) => router.push(`${cabinet.base}/members/${id}`)} />
    </Shell>
  );
}

/** Доска планов подготовки ✳ (21.11.2026): строка на спортсмена, пункты его
 *  планов по дням; щелчок по имени или «Открыть план» — раздел плана карточки. */
export function NationalPlansView({ cabinet: key }: { cabinet: CabinetKey }) {
  const router = useRouter();
  const cabinet = CABINETS[key];
  return (
    <Shell cabinet={cabinet} active="Планы подготовки">
      <PlansTimeline onOpenPlan={(id) => router.push(`${cabinet.base}/members/${id}/plan`)} />
    </Shell>
  );
}

export function NationalMemberView({ cabinet: key, id, section = 'profile' }: { cabinet: CabinetKey; id: string; section?: MemberSection }) {
  const router = useRouter();
  const cabinet = CABINETS[key];
  const member = useLoad(() => fetchMember(id), id);
  const m = member.data;
  const open = m ? SECTIONS.filter((s) => s.open(m)) : [];
  // Раздел, который этому человеку не открыт, — профиль (он есть у всех).
  const current = open.find((s) => s.id === section) ?? open[0];
  const href = (s: MemberSection) => `${cabinet.base}/members/${id}` + (s === 'profile' ? '' : '/' + s);
  // Медкарта врача и штаба ✳ (04.12.2026, просьба владельца продукта): осмотры таблицей, строка — страница осмотра
  // (`NationalExamView`); вкладок у медкарты нет. Кому УМО не открыто (и самому спортсмену) — прежний вид записей.
  const umoCard = !!m && current?.id === 'medical' && m.access.umo && key !== 'player';
  // Блок профиля своей страницей у самого спортсмена ✳ (13.12.2026): открыт с «Меню», туда и «назад», в заголовке — имя блока.
  const ownPart = key === 'player' && !!current && isPart(current.id);

  return (
    <Shell
      cabinet={cabinet}
      active={cabinet.roster}
      home={cabinet.base}
      // Профиль — имя в своей шапке; в разделе — заголовок «имя · раздел» без вкладок.
      sections={current && current.id !== 'profile' ? [] : undefined}
      // «Назад» к профилю — перед именем в заголовке раздела ✳ (22.11.2026).
      back={
        ownPart
          ? { label: 'Меню', onPress: () => router.push(MENU_PATH) }
          : current && current.id !== 'profile'
            ? { label: 'Профиль', onPress: () => router.push(href('profile')) }
            : undefined
      }
      // У медкарты — только имя ✳ (06.12.2026, просьба владельца продукта).
      pageTitle={ownPart ? current.label : m && current && current.id !== 'profile' ? m.person.name + (current.id === 'medical' ? '' : ' · ' + current.label) : undefined}
    >
      {member.error ? (
        <p className="p-6 text-[13px] text-red-600">{member.error}</p>
      ) : !m || !current ? (
        <Spinner className="m-auto self-center" />
      ) : isPart(current.id) ? (
        <MemberProfile
          member={m}
          part={current.id}
          onOpenPlan={() => router.push(href('plan'))}
          onOpenHistory={() => router.push(href('history'))}
          onOpenMedical={() => router.push(href('medical'))}
          onOpenSport={() => router.push(href('sport'))}
          onChanged={member.reload}
        />
      ) : current.id === 'profile' ? (
        <MemberProfile
          member={m}
          onOpenPlan={() => router.push(href('plan'))}
          onOpenHistory={() => router.push(href('history'))}
          onOpenMedical={() => router.push(href('medical'))}
          onOpenSport={() => router.push(href('sport'))}
          onChanged={member.reload}
          // Свой профиль в кабинете спортсмена — «Изменить данные» (Э14.9) ✳ 30.11.2026.
          heroActions={key === 'player' ? <EditDataLink /> : undefined}
          phoneHeroOnly={key === 'player'}
        />
      ) : (
        <div className="flex h-full min-h-0 flex-col overflow-y-auto">
          {current.id === 'plan' && <PlanBoard memberId={id} canCreate={m.access.planAuthor} onChanged={member.reload} />}
          {current.id === 'medical' &&
            (umoCard ? (
              <UmoExamsPanel memberId={id} onOpen={(exam) => router.push(href('medical') + '/' + exam)} />
            ) : (
              <MedicalCardView memberId={id} onChanged={member.reload} />
            ))}
          {current.id === 'history' && <HistoryTable memberId={id} />}
          {current.id === 'sport' && <SportCard memberId={id} />}
        </div>
      )}
    </Shell>
  );
}

/** Полных лет по дате рождения; без даты — по году. */
function ageOf(birthDate: string | null, birthYear: number | null) {
  const now = new Date();
  if (birthDate) {
    const [y, mo, d] = birthDate.split('-').map(Number);
    return now.getFullYear() - y - (now.getMonth() + 1 < mo || (now.getMonth() + 1 === mo && now.getDate() < d) ? 1 : 0);
  }
  return birthYear ? now.getFullYear() - birthYear : null;
}


/** Значки вкладок правой колонки карты осмотра. */
const SIDE_ICON: Record<SideTab, ReactNode> = {
  score: <Gauge size={16} />,
  clearance: <ShieldCheck size={16} />,
  summary: <FileText size={16} />,
  plan: <ListChecks size={16} />,
};

/** Страница осмотра УМО ✳ (04.12.2026): разделы карты — вкладками страницы (`?s=`), «назад» — к медкарте (таблице
 *  осмотров); заголовка нет ✳ (06.12.2026). */
export function NationalExamView({ cabinet: key, id, exam }: { cabinet: CabinetKey; id: string; exam: string }) {
  const router = useRouter();
  const cabinet = CABINETS[key];
  const member = useLoad(() => fetchMember(id), id);
  const m = member.data;
  const medical = `${cabinet.base}/members/${id}/medical`;
  const base = `${medical}/${exam}`;
  const asked = useSearchParams().get('s');
  const side: SideTab = SIDE_TABS.some((t) => t.id === asked) ? (asked as SideTab) : 'score';
  return (
    <UmoExamPanel
      side={side}
      memberId={id}
      examId={exam}
      person={
        m
          ? {
              id: m.id,
              name: m.person.name,
              sex: m.person.sex,
              age: ageOf(m.profile?.birthDate ?? null, m.person.birthYear),
              region: m.person.region,
              avatar: m.profile?.avatar ?? m.avatar,
            }
          : undefined
      }
      onDeleted={() => router.push(medical)}
      render={(_title, body) => (
        <Shell
          cabinet={cabinet}
          active={cabinet.roster}
          home={cabinet.base}
          // Вкладки шапки меняют только правую колонку карты ✳ (06.12.2026).
          sections={SIDE_TABS.map((t, i) => ({ label: t.label, icon: SIDE_ICON[t.id], href: i === 0 ? base : base + '?s=' + t.id }))}
          section={SIDE_TABS.find((t) => t.id === side)!.label}
          back={{ label: 'Медкарта', onPress: () => router.push(medical) }}
          canvas
          // Заголовка у страницы осмотра нет ✳ (06.12.2026, просьба владельца продукта): осмотр — в карточке справа.
        >
          {/* Сверху — место под прозрачную шапку со стрелкой «назад»: при прокрутке содержимое уходит под неё. */}
          <div className="flex h-full min-h-0 flex-col overflow-y-auto pt-24">{body}</div>
        </Shell>
      )}
    />
  );
}
