'use client';

/* Кабинет Оргкомитета ЕЛНТ ✳ (29.12.2026, LEAGUE.md «Роли Лиги») — один на девять ролей: разделы меню — те, на которые у
   человека есть право (`/api/league/access/`), кнопки — где он может править. У администратора
   федерации меню слева остаётся своим («Лига» выбрана), а эти разделы — её подпунктами ✳ 29.12.2026, просьба владельца
   продукта: «меню не должно меняться от страницы к странице». Страницы сезона, лиги и тура — общие (`widgets/league/useLeaguePages`). */

import { Spinner } from '@heroui/react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, type ReactNode } from 'react';

import { fetchLeagueAccess, useLoad, type LeagueAccess } from '@/entities/league';
import { LEAGUE_ROLES, ROLE_FEDERATION_ADMIN, useSession } from '@/entities/session';
import { AdminShell } from '@/views/dashboard/AdminShell';
import { RoleShell } from '@/views/workspace';
import {
  ApplicationsBoard, RegistryBoard, RolesBoard, SeasonsBoard, TransfersBoard, useDivisionPage, useSeasonPage, useTourPage,
  type DivisionSection, type LeaguePage, type SeasonSection, type TourSection,
} from '@/widgets/league';

import { LEAGUE_OFFICE, OFFICE_TABS, SEASONS, type OfficeTab } from './officeTabs';

export type { OfficeTab };

function OfficeShell({ tab, page, children }: { tab: OfficeTab; page?: LeaguePage; children: (access: LeagueAccess) => ReactNode }) {
  const { user, hasRole } = useSession();
  const access = useLoad(fetchLeagueAccess, 'league-access');
  const held = user?.roles.find((r) => LEAGUE_ROLES.includes(r.kind));
  const nav = OFFICE_TABS.filter((t) => access.data?.sections[t.section]).map(({ label, href, icon }) => ({ label, href, icon }));
  const current = OFFICE_TABS.find((t) => t.id === tab)!;
  const body = access.error ? (
    <p className="p-6 text-[13px] text-red-600">{access.error}</p>
  ) : !access.data ? (
    <Spinner className="m-auto self-center" />
  ) : access.data.sections[current.section] ? (
    children(access.data)
  ) : (
    <p className="p-6 text-[13px] text-neutral-500" data-testid="league-no-access">Раздел недоступен</p>
  );
  if (hasRole(ROLE_FEDERATION_ADMIN))
    return (
      <AdminShell active="Лига" title={page?.title} home={page?.home} child={current.label} sections={page?.sections} section={page?.section} sub={page?.sub} bleed>
        {body}
      </AdminShell>
    );
  return (
    <RoleShell
      kind={LEAGUE_ROLES}
      title={held?.label ?? 'Лига'}
      nav={nav}
      active={current.label}
      home={page?.home ?? LEAGUE_OFFICE}
      pageTitle={page?.title}
      sections={page?.sections}
      section={page?.section}
      sub={page?.sub}
      bleed
    >
      {body}
    </RoleShell>
  );
}

export function LeagueOfficeView({ tab }: { tab: OfficeTab }) {
  const router = useRouter();
  // Замена, а не переход: «назад» не возвращает на пустую страницу выбора сезона.
  const openSeason = useCallback((id: string) => router.replace(`${SEASONS}/${id}/leagues`), [router]);
  return (
    <OfficeShell tab={tab}>
      {({ sections: s }) => {
        if (tab === 'applications' || tab === 'payments') return <ApplicationsBoard key={tab} kind={tab} />;
        if (tab === 'players') return <RegistryBoard canEdit={s.registry === 'edit'} />;
        if (tab === 'transfers') return <TransfersBoard canEdit={s.transfers === 'edit'} />;
        if (tab === 'roles') return <RolesBoard />;
        return <SeasonsBoard canEdit={s.tours === 'edit'} onOpen={openSeason} />;
      }}
    </OfficeShell>
  );
}

const Page = ({ page }: { page: LeaguePage }) => (
  <OfficeShell tab="seasons" page={{ ...page, home: page.home ?? SEASONS }}>
    {() => page.body}
  </OfficeShell>
);
export const LeagueSeasonView = ({ id, section }: { id: string; section: SeasonSection }) => <Page page={useSeasonPage({ id, section, base: LEAGUE_OFFICE })} />;
export const LeagueDivisionView = ({ id, section }: { id: string; section: DivisionSection }) => <Page page={useDivisionPage({ id, section, base: LEAGUE_OFFICE })} />;
export function LeagueTourView({ id, section }: { id: string; section: TourSection }) {
  const view = useSearchParams().get('view') === 'day' ? 'day' : 'list';
  return <Page page={useTourPage({ id, section, base: LEAGUE_OFFICE, view })} />;
}
