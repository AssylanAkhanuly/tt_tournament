/* «Сборные» — `/teams` ✳ (03.12.2026, «ТЗ новый сайт» — «Сборные»: национальная, юношеская до 19, кадетская до 15;
   ✳ 24.12.2026 — по структуре сайта федерации: три команды (`/teams`, `/teams/para`, `/teams/deaf`), в каждой — основная,
   юношеская до 19/17 и кадетская до 15/13 — в «Фильтре» под снимком, рядом поиск ✳ 28.12.2026;
   тренерский состав; SITE.md). Команда — меню «Спортсмены» шапки, возраст — `?team=junior`, по умолчанию основная; на снимке — название, ниже —
   тренеры, мужчины, женщины. Возраста и рейтинга здесь нет (решение владельца продукта 12.12.2026): они в карточке рейтинга,
   её открывает щелчок. Данные — `server/site/teams.ts`: только поля, названные ТЗ сайта.
   ✳ 20.12.2026 — новый вид сайта: карточки людей как на главной, весь состав сразу, вместо карусели по одному. */

import Link from 'next/link';

import { db } from '@/server/db/client';
import { nationalTeams, TEAM_KEYS, type Team, type TeamKey } from '@/server/site/teams';
import { DIVISION_SPORT, type Division } from '@/shared/lib/divisions';
import { placeholderFigure } from '@/shared/lib/figure';

import { INNER } from './court/courtStyles';
import { EMPTY, FOCUS } from './landingStyles';
import { HeroSearch, PageHero, Toolbar } from './PageHero';
import { SiteFilterMenu, type FilterMenuGroup } from './SiteFilters';
import { HEADING, SiteFrame } from './SiteFrame';
import { ofAthlete, ofCoach, type Person } from './teamPeople';

/** Отбор «Возраст»: основная — без параметра. */
const AGES: FilterMenuGroup = { label: 'Возраст', name: 'team', all: 'Основная', options: [['junior', 'Юношеская · до 19/17'], ['cadet', 'Кадетская · до 15/13']] };

/** Сколько призовых мест под карточкой. */
const ACHIEVEMENTS = 2;

/** Найдены все слова запроса: порядок, регистр и «ё» не важны. */
const plain = (s: string) => s.toLowerCase().replaceAll('ё', 'е');
const named = (q: string) => {
  const words = plain(q).split(/\s+/).filter(Boolean);
  return (p: { name: string }) => words.every((w) => plain(p.name).includes(w));
};

/** Фамилия и имя; запись не «Фамилия Имя Отчество» (со скобками, длиннее) — целиком. */
const shortOf = (name: string) => (name.split(/\s+/).length > 3 || /[([]/.test(name) ? name : name.split(/\s+/).slice(0, 2).join(' '));

/** Подложка: тренеры — тёмно-синяя, мужчины — синяя, женщины — голубая. */
const TONE = { coach: 'from-sky-900 to-sky-950', m: 'from-sky-600 to-sky-950', f: 'from-qtt-sky to-sky-600' };

function PersonCard({ p, tone, testId }: { p: Person; tone: keyof typeof TONE; testId: string }) {
  const body = (
    <>
      <span className={`relative isolate block aspect-[.76] overflow-hidden sm:aspect-[.92] rounded-[1.5rem] bg-linear-to-b text-white ${TONE[tone]}`}>
        {/* Снимок «в рост» без фона стоит на нижнем крае; обычное фото заполняет карточку; нет ни того, ни другого — контур. */}
        {/* eslint-disable-next-line @next/next/no-img-element -- снимок из хранилища или контур */}
        <img src={p.figure || p.photo || placeholderFigure(p.id, p.sex)} alt="" loading="lazy" className={`-z-10 transition-transform duration-500 group-hover:scale-[1.04] ${!p.figure && p.photo ? 'absolute inset-0 size-full object-cover object-top' : 'absolute inset-x-0 bottom-0 mx-auto h-[94%] w-full object-contain object-bottom'} ${p.figure || p.photo ? '' : 'opacity-60 brightness-0 invert'}`} data-testid="team-athlete-photo" data-photo={p.figure ? 'figure' : p.photo ? 'photo' : 'none'} />
        <span className="absolute inset-x-2 bottom-2 flex flex-col items-center gap-0.5 rounded-[1.0625rem] bg-sky-950/60 px-2 py-2.5 text-center backdrop-blur-md md:px-3 md:py-3">
          <span className="text-[1rem] leading-[1.15] font-medium tracking-[-0.025em] text-balance md:text-[1.1875rem]" data-testid="team-athlete-surname">{shortOf(p.name)}</span>
          {p.role && <span className="text-[0.8125rem] leading-[1.25] text-balance text-white/90 md:text-[0.875rem]" data-testid="team-role">{p.role}</span>}
        </span>
      </span>
      {p.achievements.length > 0 && (
        <span className="flex flex-col gap-1.5" data-testid="team-achievements">
          {p.achievements.slice(0, ACHIEVEMENTS).map((a) => <span key={a.tournamentId} className="text-[0.9375rem] leading-[1.35] text-neutral-700" data-testid="team-achievement" data-place={a.place}><b className="font-semibold text-sky-950">{a.place} место</b> · {a.tournament}{a.year && `, ${a.year}`}</span>)}
        </span>
      )}
    </>
  );
  const cls = 'group flex w-full flex-col gap-3 rounded-[1.5rem]';
  return (
    <li className="flex" data-testid={testId} data-athlete={p.name}>
      {p.href ? <Link href={p.href} className={`${cls} ${FOCUS}`}>{body}</Link> : <div className={cls}>{body}</div>}
    </li>
  );
}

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
      <PageHero title={DIVISION_SPORT[team.division]} note={age && <span data-testid="team-age">{AGES.options.find(([v]) => v === age)?.[1]}</span>} />
      <Toolbar>
        <HeroSearch action={base} q={q} placeholder="Поиск по имени" testId="team-search" submitTestId="team-search-submit" keep={{ team: age }} />
        <SiteFilterMenu groups={[AGES]} base={base} params={{ team: age, q: q || undefined }} testId="team-filter" />
      </Toolbar>
      <div className={`${INNER} flex flex-col gap-14 pt-9 md:gap-20 md:pt-14`} data-testid="team" data-team={team.key} data-division={team.division}>
        {sections.map((s) => (
          <section key={s.testId} aria-label={s.title} data-testid={s.testId}>
            <h2 className={`${HEADING} m-0 mb-5 md:mb-8`}>{s.title}</h2>
            <ul className="m-0 grid list-none grid-cols-2 gap-x-3 gap-y-6 p-0 md:grid-cols-3 md:gap-x-4 md:gap-y-9 lg:grid-cols-4">{s.people.map((p) => <PersonCard key={p.id} p={p} tone={s.tone} testId={s.item} />)}</ul>
          </section>
        ))}
        {q ? !sections.length && <p className={EMPTY} data-testid="team-empty">Ничего не найдено</p>
          : !team.men.length && !team.women.length && <p className={EMPTY} data-testid="team-empty">Состав не объявлен</p>}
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
