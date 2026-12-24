/* «Сборные» — `/teams` ✳ (03.12.2026, «ТЗ новый сайт» — «Сборные»: национальная, юношеская до 19, кадетская до 15;
   ✳ 24.12.2026 — по структуре сайта федерации: три команды (`/teams`, `/teams/para`, `/teams/deaf`), в каждой — основная,
   юношеская до 19/17 и кадетская до 15/13;
   тренерский состав; SITE.md). Три сборные — вкладками на снимке (`?team=junior`, по умолчанию национальная), ниже —
   тренеры, мужчины, женщины. Возраста и рейтинга здесь нет (решение владельца продукта 12.12.2026): они в карточке рейтинга,
   её открывает щелчок. Данные — `server/site/teams.ts`: только поля, названные ТЗ сайта.
   ✳ 20.12.2026 — новый вид сайта: карточки людей как на главной, весь состав сразу, вместо карусели по одному. */

import Link from 'next/link';

import { db } from '@/server/db/client';
import { DIVISION_TITLE, nationalTeams, TEAM_KEYS, type Team, type TeamKey } from '@/server/site/teams';
import type { Division } from '@/shared/lib/divisions';
import { placeholderFigure } from '@/shared/lib/figure';

import { INNER } from './court/courtStyles';
import { EMPTY, FOCUS } from './landingStyles';
import { PageHero } from './PageHero';
import { GLASS, GLASS_OFF, GLASS_ON, HEADING, SiteFrame } from './SiteFrame';
import { ofAthlete, ofCoach, type Person } from './teamPeople';

const TABS: [TeamKey, string][] = [
  ['adult', 'Основная'],
  ['junior', 'Юношеская (до 19/17)'],
  ['cadet', 'Кадетская (до 15/13)'],
];

const DIVISION_TABS: [Division, string][] = [
  ['main', 'Национальная'],
  ['para', 'Пара'],
  ['deaf', 'Сурдо'],
];

/** Адрес команды: основная — `/teams`, пара и сурдо — `/teams/para`, `/teams/deaf`. */
const pathOf = (d: Division) => (d === 'main' ? '/teams' : `/teams/${d}`);

/** Сколько призовых мест под карточкой. */
const ACHIEVEMENTS = 2;

/** Фамилия и имя; запись не «Фамилия Имя Отчество» (со скобками, длиннее) — целиком. */
const shortOf = (name: string) => (name.split(/\s+/).length > 3 || /[([]/.test(name) ? name : name.split(/\s+/).slice(0, 2).join(' '));

/** Подложка: тренеры — тёмно-синяя, мужчины — синяя, женщины — голубая. */
const TONE = { coach: 'from-sky-900 to-sky-950', m: 'from-sky-600 to-sky-950', f: 'from-qtt-sky to-sky-600' };

function PersonCard({ p, tone, testId }: { p: Person; tone: keyof typeof TONE; testId: string }) {
  const body = (
    <>
      <span className={`relative isolate block aspect-[.76] overflow-hidden sm:aspect-[.92] rounded-[24px] bg-linear-to-b text-white ${TONE[tone]}`}>
        {/* Снимок «в рост» без фона стоит на нижнем крае; обычное фото заполняет карточку; нет ни того, ни другого — контур. */}
        {/* eslint-disable-next-line @next/next/no-img-element -- снимок из хранилища или контур */}
        <img src={p.figure || p.photo || placeholderFigure(p.id, p.sex)} alt="" loading="lazy" className={`-z-10 transition-transform duration-500 group-hover:scale-[1.04] ${!p.figure && p.photo ? 'absolute inset-0 size-full object-cover object-top' : 'absolute inset-x-0 bottom-0 mx-auto h-[94%] w-full object-contain object-bottom'} ${p.figure || p.photo ? '' : 'opacity-60 brightness-0 invert'}`} data-testid="team-athlete-photo" data-photo={p.figure ? 'figure' : p.photo ? 'photo' : 'none'} />
        <span className="absolute inset-x-2 bottom-2 flex flex-col items-center gap-0.5 rounded-[17px] bg-sky-950/60 px-2 py-2.5 text-center backdrop-blur-md md:px-3 md:py-3">
          <span className="text-[16px] leading-[1.15] font-medium tracking-[-0.025em] text-balance md:text-[19px]" data-testid="team-athlete-surname">{shortOf(p.name)}</span>
          {p.role && <span className="text-[13px] leading-[1.25] text-balance text-white/90 md:text-[14px]" data-testid="team-role">{p.role}</span>}
        </span>
      </span>
      {p.achievements.length > 0 && (
        <span className="flex flex-col gap-1.5" data-testid="team-achievements">
          {p.achievements.slice(0, ACHIEVEMENTS).map((a) => <span key={a.tournamentId} className="text-[15px] leading-[1.35] text-neutral-700" data-testid="team-achievement" data-place={a.place}><b className="font-semibold text-sky-950">{a.place} место</b> · {a.tournament}{a.year && `, ${a.year}`}</span>)}
        </span>
      )}
    </>
  );
  const cls = 'group flex w-full flex-col gap-3 rounded-[24px]';
  return (
    <li className="flex" data-testid={testId} data-athlete={p.name}>
      {p.href ? <Link href={p.href} className={`${cls} ${FOCUS}`}>{body}</Link> : <div className={cls}>{body}</div>}
    </li>
  );
}

export function TeamsView({ team }: { team: Team }) {
  const sections = [
    { title: 'Тренерский состав', tone: 'coach' as const, testId: 'team-coaches', item: 'team-coach', people: team.coaches.map(ofCoach) },
    { title: 'Мужчины', tone: 'm' as const, testId: 'team-men', item: 'team-athlete', people: team.men.map(ofAthlete) },
    { title: 'Женщины', tone: 'f' as const, testId: 'team-women', item: 'team-athlete', people: team.women.map(ofAthlete) },
  ].filter((s) => s.people.length);
  return (
    <SiteFrame testId="site-teams">
      <PageHero title={DIVISION_TITLE[team.division]}>
        <div className="flex flex-col gap-2.5 lg:items-end">
          <nav aria-label="Команды" className="-mx-5 flex max-w-[100vw] gap-1.5 overflow-x-auto px-5 [scrollbar-width:none] md:mx-0 md:px-0">
            {DIVISION_TABS.map(([d, label]) => (
              <Link key={d} href={pathOf(d)} scroll={false} aria-current={team.division === d ? 'page' : undefined} className={`${GLASS} ${team.division === d ? GLASS_ON : GLASS_OFF}`} data-testid="team-division-tab" data-division={d}>{label}</Link>
            ))}
          </nav>
          <nav aria-label="Возраст" className="-mx-5 flex max-w-[100vw] gap-1.5 overflow-x-auto px-5 [scrollbar-width:none] md:mx-0 md:px-0">
            {TABS.map(([key, label]) => (
              <Link key={key} href={key === 'adult' ? pathOf(team.division) : `${pathOf(team.division)}?team=${key}`} scroll={false} aria-current={team.key === key ? 'page' : undefined} className={`${GLASS} ${team.key === key ? GLASS_ON : GLASS_OFF}`} data-testid="team-tab" data-team={key}>{label}</Link>
            ))}
          </nav>
        </div>
      </PageHero>
      <div className={`${INNER} flex flex-col gap-14 pt-9 md:gap-20 md:pt-14`} data-testid="team" data-team={team.key} data-division={team.division}>
        {sections.map((s) => (
          <section key={s.testId} aria-label={s.title} data-testid={s.testId}>
            <h2 className={`${HEADING} m-0 mb-5 md:mb-8`}>{s.title}</h2>
            <ul className="m-0 grid list-none grid-cols-2 gap-x-3 gap-y-6 p-0 md:grid-cols-3 md:gap-x-4 md:gap-y-9 lg:grid-cols-4">{s.people.map((p) => <PersonCard key={p.id} p={p} tone={s.tone} testId={s.item} />)}</ul>
          </section>
        ))}
        {!team.men.length && !team.women.length && <p className={EMPTY} data-testid="team-empty">Состав не объявлен</p>}
      </div>
    </SiteFrame>
  );
}

/** Страница команды: `division` — из адреса, возраст — `?team=` (по умолчанию основная). Общая для `/teams` и
 *  `/teams/<para|deaf>`. */
export async function teamPage(division: Division, team: string | undefined) {
  const key = (TEAM_KEYS as readonly string[]).includes(team ?? '') ? (team as TeamKey) : 'adult';
  const teams = await nationalTeams(db(), division);
  return <TeamsView team={teams.find((t) => t.key === key)!} />;
}
