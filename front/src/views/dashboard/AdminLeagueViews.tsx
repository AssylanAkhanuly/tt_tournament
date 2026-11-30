'use client';

/* Страницы Лиги в кабинете администратора федерации ✳ (19.11.2026, LEAGUE.md):
   сезон (разделы «Лиги · Команды · Итоги») → лига-дивизион («Таблица · Команды ·
   Туры») → тур (встречи и окно счёта). Сезоны стоят в календаре рядом с
   турнирами (`DashboardView`), своего раздела в меню у Лиги нет; знак в шапке
   ведёт на уровень выше: тур → туры лиги → сезон → календарь. Страницы — общие
   с председателем ГСК (`widgets/league/useLeaguePages`, ✳ 30.11.2026); здесь
   только оболочка кабинета. Заголовок и разделы вкладками в рабочей области,
   сайдбар — «Календарь»; хлебных крошек нет (решение владельца продукта 21.11.2026). */

import { useSearchParams } from 'next/navigation';

import {
  useDivisionPage,
  useSeasonPage,
  useTourPage,
  type DivisionSection,
  type LeaguePage,
  type SeasonSection,
  type TourScheduleView,
  type TourSection,
} from '@/widgets/league';

import { AdminShell } from './AdminShell';
import { LEAGUE_BASE as BASE } from './leagueHref';

function Page({ page }: { page: LeaguePage }) {
  return (
    <AdminShell active="Календарь" sections={page.sections} section={page.section} sub={page.sub} title={page.title} home={page.home} bleed>
      {page.body}
    </AdminShell>
  );
}

export function AdminSeasonView({ id, section }: { id: string; section: SeasonSection }) {
  return <Page page={useSeasonPage({ id, section, base: BASE })} />;
}

export function AdminDivisionView({ id, section }: { id: string; section: DivisionSection }) {
  return <Page page={useDivisionPage({ id, section, base: BASE })} />;
}

export type { TourSection };

export function AdminTourView({ id, section }: { id: string; section: TourSection }) {
  const view: TourScheduleView = useSearchParams().get('view') === 'day' ? 'day' : 'list';
  return <Page page={useTourPage({ id, section, base: BASE, view })} />;
}
