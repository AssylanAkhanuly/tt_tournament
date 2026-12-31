/* «Сборные» — `/teams` ✳ (03.12.2026, «ТЗ новый сайт» — «Сборные»: национальная, юношеская до 19, кадетская до 15;
   ✳ 24.12.2026 — по структуре сайта федерации: три команды (`/teams`, `/teams/para`, `/teams/deaf`), в каждой — основная,
   юношеская до 19/17 и кадетская до 15/13 — в «Фильтре» под снимком, рядом поиск ✳ 28.12.2026;
   тренерский состав; SITE.md). Команда — меню «Спортсмены» шапки, возраст — `?team=junior`, по умолчанию основная; на снимке — название, ниже —
   тренеры, мужчины, женщины. Возраста и рейтинга здесь нет (решение владельца продукта 12.12.2026): они в карточке рейтинга,
   её открывает щелчок. Данные — `server/site/teams.ts`: только поля, названные ТЗ сайта.
   ✳ 20.12.2026 — новый вид сайта: карточки людей как на главной, весь состав сразу, вместо карусели по одному. */

import { db } from '@/server/db/client';
import { nationalTeams, TEAM_KEYS, type Team, type TeamKey } from '@/server/site/teams';
import { DIVISION_SPORT, type Division } from '@/shared/lib/divisions';
import { T } from '@/shared/i18n/Site';

import { INNER } from './court/courtStyles';
import { EMPTY } from './landingStyles';
import { HeroSearch, PageHero, Toolbar } from './PageHero';
import { SiteFilterMenu, type FilterMenuGroup } from './SiteFilters';
import { HEADING, SiteFrame } from './SiteFrame';
import { PersonCard } from './PersonCard';
import { ofAthlete, ofCoach } from './teamPeople';

/** Отбор «Возраст»: основная — без параметра. */
const AGES: FilterMenuGroup = { label: 'Возраст', name: 'team', all: 'Основная', options: [['junior', 'Юношеская · до 19/17'], ['cadet', 'Кадетская · до 15/13']] };

/** Найдены все слова запроса: порядок, регистр и «ё» не важны. */
const plain = (s: string) => s.toLowerCase().replaceAll('ё', 'е');
const named = (q: string) => {
  const words = plain(q).split(/\s+/).filter(Boolean);
  return (p: { name: string }) => words.every((w) => plain(p.name).includes(w));
};

export function TeamsView({ team, q }: { team: Team; q: string }) {
  const base = team.division === 'main' ? '/teams' : `/teams/${team.division}`;
  const age = team.key === 'adult' ? undefined : team.key;
  const found = named(q);
  const sections = [
    { title: 'Тренерский состав', tone: 'coach' as const, testId: 'team-coaches', item: 'team-coach', people: team.coaches.map(ofCoach) },
    { title: 'Мужчины', tone: 'm' as const, testId: 'team-men', item: 'team-athlete', people: team.men.map(ofAthlete) },
    { title: 'Женщины', tone: 'f' as const, testId: 'team-women', item: 'team-athlete', people: team.women.map(ofAthlete) },
  ].map((s) => ({ ...s, people: s.people.filter(found) })).filter((s) => s.people.length);
  return (
    <SiteFrame testId="site-teams">
      {/* ✳ 25.12.2026 (просьба владельца продукта) вкладки «Национальная · Пара · Сурдо» и «Основная · Юношеская · Кадетская» на снимке
          сняты: команду выбирают в меню «Спортсмены» шапки, ✳ 28.12.2026 возраст — в «Фильтре» под снимком, выбранный — под заголовком. */}
      <PageHero title={DIVISION_SPORT[team.division]} note={age && <span data-testid="team-age"><T>{AGES.options.find(([v]) => v === age)?.[1]}</T></span>} />
      <Toolbar>
        <HeroSearch action={base} q={q} placeholder="Поиск по имени" testId="team-search" submitTestId="team-search-submit" keep={{ team: age }} />
        <SiteFilterMenu groups={[AGES]} base={base} params={{ team: age, q: q || undefined }} testId="team-filter" />
      </Toolbar>
      <div className={`${INNER} flex flex-col gap-14 pt-9 md:gap-20 md:pt-14`} data-testid="team" data-team={team.key} data-division={team.division}>
        {sections.map((s) => (
          <section key={s.testId} aria-label={s.title} data-testid={s.testId}>
            <h2 className={`${HEADING} m-0 mb-5 md:mb-8`}><T>{s.title}</T></h2>
            <ul className="m-0 grid list-none grid-cols-2 gap-x-3 gap-y-6 p-0 md:grid-cols-3 md:gap-x-4 md:gap-y-9 lg:grid-cols-4">{s.people.map((p) => <PersonCard key={p.id} p={p} tone={s.tone} testId={s.item} />)}</ul>
          </section>
        ))}
        {q ? !sections.length && <p className={EMPTY} data-testid="team-empty"><T>Ничего не найдено</T></p>
          : !team.men.length && !team.women.length && <p className={EMPTY} data-testid="team-empty"><T>Состав не объявлен</T></p>}
      </div>
    </SiteFrame>
  );
}

/** Страница команды: `division` — из адреса, возраст — `?team=` (по умолчанию основная), поиск — `?q=`. Общая для `/teams` и
 *  `/teams/<para|deaf>`. */
export async function teamPage(division: Division, query: { team?: string; q?: string | string[] }) {
  const key = (TEAM_KEYS as readonly string[]).includes(query.team ?? '') ? (query.team as TeamKey) : 'adult';
  const q = String([query.q ?? ''].flat()[0] ?? '').trim().slice(0, 200);
  const teams = await nationalTeams(db(), division);
  return <TeamsView team={teams.find((t) => t.key === key)!} q={q} />;
}
