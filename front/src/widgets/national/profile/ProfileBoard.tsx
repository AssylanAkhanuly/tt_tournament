'use client';

/* Профиль спортсмена на широком экране ✳ 17.12.2026 (просьба владельца продукта: «страницу — заново, по образцу»;
   образец — «NBA Player Profile — Stats Dashboard UI», Nixtio, dribbble.com/shots/27056095), языком главной сайта
   (`shared/ui/SiteKit`):
   - сцена во всю ширину: слева фигура (снимок «в рост» или контур своего пола), посередине место в листе крупной
     контурной цифрой — как номер на майке у образца — в кольце доли побед, вокруг подписи «рейтинг, матчей, побед,
     изменение»; справа имя узкой прописными, три плитки «Победы · Поражения · Доля побед» (первая золотая, последняя
     светлая, как у образца) и четыре плитки сведений (возраст, место, регион, форма) — без повторов чисел у кольца;
   - ниже слева — динамика рейтинга (`RatingBlock`), справа — последние встречи карточками счёта, как у образца: обе
     стороны, крупный счёт, «В» и «П» под ним, турнир и изменение рейтинга.
   Прежний вид (шапка «Наши игроки», «Форма» и «Матчи» отдельными плитками) снят тем же днём. Телефон — прежний столбец
   (`PlayerProfileView`). Данные — та же рейтинговая карточка; три месяца — окно наше, как у `Kpis`. */

import type { ReactNode } from 'react';

import { num2, signed2, type RatingEntry, type useRatingCard } from '@/entities/rating';
import { placeholderFigure } from '@/shared/lib/figure';
import { CONDENSED, Tag } from '@/shared/ui/SiteKit';

import { RatingBlock } from './RatingBlock';

const BOX = 'rounded-3xl glass';
const MONTHS = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const dayMonth = (iso: string) => Number(iso.slice(8, 10)) + ' ' + (MONTHS[Number(iso.slice(5, 7)) - 1] ?? '') + ' ' + iso.slice(0, 4);

function ageOf(birthDate: string | null, birthYear: number | null): number | null {
  if (birthDate) {
    const b = new Date(birthDate);
    const now = new Date();
    return now.getFullYear() - b.getFullYear() - (now < new Date(now.getFullYear(), b.getMonth(), b.getDate()) ? 1 : 0);
  }
  return birthYear ? new Date().getFullYear() - birthYear : null;
}

const yearsWord = (n: number) => (n % 10 === 1 && n % 100 !== 11 ? 'год' : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? 'года' : 'лет');

/** Подпись блока — золотой узкой прописными, как заголовки главной. */
const Title = ({ children }: { children: ReactNode }) => <h2 className={`${CONDENSED} m-0 text-[20px] leading-none text-yellow-400`}>{children}</h2>;

/** Подпись вокруг кольца: число и что это. */
function Orbit({ value, label, className, testId }: { value: ReactNode; label: string; className: string; testId?: string }) {
  return (
    <span className={`absolute flex flex-col items-center text-center ${className}`} data-testid={testId}>
      <span className={`${CONDENSED} text-[12px] text-white/60`}>{label}</span>
      <span className={`${CONDENSED} text-[22px] leading-none text-white tabular-nums`}>{value}</span>
    </span>
  );
}

/** Плитка сцены: подпись, число; `tone` — золотая, светлая или стекло. */
function Tile({ label, value, tone = 'glass', testId }: { label: string; value: ReactNode; tone?: 'gold' | 'light' | 'glass'; testId?: string }) {
  const look = tone === 'gold' ? 'bg-yellow-400 text-sky-950' : tone === 'light' ? 'bg-[var(--color-white)] text-sky-950' : 'border border-white/20 bg-white/10 text-white backdrop-blur-md';
  return (
    <span className={`flex min-w-0 flex-col items-center justify-center gap-1 rounded-2xl px-3 py-3 ${look}`} data-testid={testId}>
      <span className={`${CONDENSED} text-[12px] opacity-75`}>{label}</span>
      <span className={`${CONDENSED} truncate text-[24px] leading-none tabular-nums`}>{value}</span>
    </span>
  );
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0] ?? '')
    .join('')
    .toUpperCase();

/** Лицо стороны: снимок или буквы в круге. */
function Face({ name, src, mine = false }: { name: string; src?: string | null; mine?: boolean }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element -- фото учётки
    <img src={src} alt="" className="size-14 rounded-full object-cover object-top ring-2 ring-white/60" />
  ) : (
    <span className={`${CONDENSED} grid size-14 place-items-center rounded-full text-[18px] ring-2 ring-white/40 ${mine ? 'bg-yellow-400 text-sky-950' : 'bg-white/15 text-white'}`}>{initials(name)}</span>
  );
}

/** Карточка встречи — как карточки счёта образца: обе стороны, крупный счёт, метки «В» и «П» под ним. */
function MatchCard({ m, me, avatar }: { m: RatingEntry; me: string; avatar: string | null }) {
  const [a, b] = m.score.split(':');
  const short = (n: string) => {
    const [f = '', g = ''] = n.split(/\s+/);
    return f + (g ? ' ' + g[0] + '.' : '');
  };
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 rounded-2xl border border-white/15 bg-white/[0.07] px-4 py-4" data-testid="profile-match">
      <span className="flex min-w-0 flex-col items-center gap-1.5 text-center">
        <Face name={me} src={avatar} mine />
        <span className={`${CONDENSED} max-w-full truncate text-[14px] text-white`}>{short(me)}</span>
      </span>
      <span className="flex flex-col items-center gap-1.5">
        <span className="text-[11.5px] text-white/60 tabular-nums">{dayMonth(m.occurredAt)}</span>
        <span className={`${CONDENSED} text-[40px] leading-none text-white tabular-nums`}>
          {a} <span className="text-white/40">–</span> {b}
        </span>
        <span className="flex gap-6">
          <span className={`${CONDENSED} rounded px-2 text-[12px] ${m.won ? 'bg-yellow-400 text-sky-950' : 'bg-rose-600 text-white'}`}>{m.won ? 'В' : 'П'}</span>
          <span className={`${CONDENSED} rounded px-2 text-[12px] ${m.won ? 'bg-rose-600 text-white' : 'bg-yellow-400 text-sky-950'}`}>{m.won ? 'П' : 'В'}</span>
        </span>
        <span className={'text-[12px] tabular-nums ' + (m.delta >= 0 ? 'text-emerald-300' : 'text-rose-300')}>рейтинг {signed2(m.delta)}</span>
      </span>
      <span className="flex min-w-0 flex-col items-center gap-1.5 text-center">
        <Face name={m.opponentName ?? '—'} />
        <span className={`${CONDENSED} max-w-full truncate text-[14px] text-white`}>{short(m.opponentName ?? '—')}</span>
      </span>
      <span className="col-span-3 truncate text-center text-[12px] text-white/55">{m.tournamentName ?? m.kindLabel}</span>
    </li>
  );
}

export function ProfileBoard({ userId, card, avatar, ownPage, actions, badge, heroOnly = false }: {
  userId: string;
  card: ReturnType<typeof useRatingCard>;
  avatar: string | null;
  ownPage: boolean;
  /** Кнопки на сцене («Изменить данные» своего профиля, действия тренера клуба). */
  actions?: ReactNode;
  /** Пометка над именем («Удалён из рейтинга …»). */
  badge?: ReactNode;
  /** Только сцена — блоки открываются своими страницами из меню. */
  heroOnly?: boolean;
}) {
  const data = card.data;
  if (!data) return null;
  const r = data.profile;
  const removed = !!r.removedAt;
  const [surname = '', ...rest] = r.name.split(/\s+/);
  const years = ageOf(r.birthDate, r.birthYear);
  const sex = r.sex === 'm' || r.sex === 'f' ? r.sex : '';
  const figure = r.figure ?? null;
  // Сервер отдаёт историю новыми вперёд.
  const history = data.history.filter((h) => !h.isReverted);
  const matches = history.filter((h) => h.kind === 'match');
  const last5 = matches.slice(0, 5);
  const from3 = (() => {
    const d = new Date();
    d.setMonth(d.getMonth() - 3);
    return d.toISOString().slice(0, 10);
  })();
  const before3 = history.find((h) => h.occurredAt.slice(0, 10) < from3);
  const oldest = history.at(-1);
  const change3 = history.length ? r.value - (before3 ? before3.after : oldest?.kind === 'start' ? oldest.after : (oldest?.before ?? r.value)) : 0;
  const wins = r.wins ?? 0;
  const losses = r.losses ?? 0;
  const share = wins + losses ? wins / (wins + losses) : null;
  const RING = 2 * Math.PI * 118;

  const stage = (
    <section
      className={
        'relative isolate grid min-h-[470px] grid-cols-[minmax(0,1fr)_minmax(0,0.95fr)_minmax(0,1.05fr)] items-stretch overflow-hidden rounded-3xl border border-white/20 ' +
        (removed
          ? 'bg-[linear-gradient(120deg,var(--color-rose-800),var(--color-sky-900)_55%,var(--color-sky-950))]'
          : 'bg-[linear-gradient(120deg,var(--color-sky-500),var(--color-sky-800)_50%,var(--color-sky-950))]')
      }
      data-testid="member-hero"
      data-danger={removed ? 'yes' : undefined}
    >
      <span aria-hidden className="pointer-events-none absolute -top-32 left-1/3 -z-10 size-[520px] rounded-full bg-[radial-gradient(circle,color-mix(in_srgb,var(--color-yellow-400)_22%,transparent),transparent_65%)]" />
      {/* Фигура — слева, низом на край сцены. */}
      <div className="relative min-h-0">
        {/* eslint-disable-next-line @next/next/no-img-element -- снимок из хранилища или контур из `public` */}
        <img
          src={figure ?? placeholderFigure(userId, sex)}
          alt=""
          aria-hidden
          className={`absolute bottom-0 left-[56%] h-[104%] w-auto max-w-none -translate-x-1/2 object-contain object-bottom ${figure ? 'drop-shadow-[0_20px_40px_rgb(0_0_0_/_.35)]' : 'opacity-35 brightness-0 invert'}`}
          data-testid="member-figure"
          data-photo={figure ? 'yes' : 'no'}
        />
      </div>
      {/* Посередине — место в листе контурной цифрой в кольце доли побед. */}
      <div className="relative grid place-items-center">
        <svg viewBox="0 0 260 260" className="absolute size-[230px] -rotate-90" aria-hidden>
          <circle cx="130" cy="130" r="118" fill="none" stroke="color-mix(in srgb, white 14%, transparent)" strokeWidth="4" />
          {share !== null && (
            <circle cx="130" cy="130" r="118" fill="none" stroke="var(--color-yellow-400)" strokeWidth="6" strokeLinecap="round" strokeDasharray={`${share * RING} ${RING}`} />
          )}
        </svg>
        <span className="relative flex flex-col items-center" data-testid="member-place">
          <span className={`${CONDENSED} text-[120px] leading-none text-transparent tabular-nums [-webkit-text-stroke:2px_color-mix(in_srgb,white_55%,transparent)]`}>
            {removed ? '—' : data.place}
          </span>
          <span className={`${CONDENSED} -mt-2 text-[13px] text-white/70`}>{removed ? 'вне листа' : 'место из ' + data.of}</span>
        </span>
        <Orbit value={num2(r.value)} label="Рейтинг" className="top-5" testId="kpi-rating" />
        <Orbit testId="kpi-matches" value={r.matchesPlayed} label="Матчей" className="top-1/2 left-0 -translate-y-1/2" />
        <Orbit value={share === null ? '—' : Math.round(share * 100) + '%'} label="Побед" className="top-1/2 right-0 -translate-y-1/2" />
        <Orbit value={signed2(change3)} label="За 3 мес" className="bottom-5" />
      </div>
      {/* Справа — имя и плитки. */}
      <div className="flex min-w-0 flex-col justify-center gap-4 py-8 pr-8">
        <span className="flex flex-wrap items-center gap-2">
          {badge ?? <Tag tone={r.status === 'active' ? 'gold' : 'red'}>{r.statusLabel}</Tag>}
        </span>
        <h1 className="m-0 flex flex-col" data-testid="member-name">
          <span className={`${CONDENSED} text-[20px] leading-none text-white/80`}>{rest.join(' ')}</span>
          <span className={`${CONDENSED} text-[56px] leading-[0.92] text-white [overflow-wrap:anywhere]`}>{surname}</span>
        </h1>
        <span className="grid grid-cols-3 gap-2">
          <Tile label="Победы" value={wins} tone="gold" testId="kpi-wins" />
          <Tile label="Поражения" value={losses} testId="kpi-losses" />
          <Tile label="Доля побед" value={share === null ? '—' : Math.round(share * 100) + '%'} tone="light" testId="kpi-share" />
        </span>
        <span className="grid grid-cols-2 gap-2">
          <Tile label="Возраст" value={years === null ? '—' : years + ' ' + yearsWord(years)} />
          <Tile label="Место" value={removed ? '—' : data.place + ' из ' + data.of} />
          <Tile label="Регион" value={r.region || '—'} />
          <span className="flex min-w-0 flex-col items-center justify-center gap-1.5 rounded-2xl border border-white/20 bg-white/10 px-3 py-3 backdrop-blur-md" data-testid="kpi-form">
            <span className={`${CONDENSED} text-[12px] text-white/75`}>Форма</span>
            <span className="flex gap-1">
              {last5.length ? (
                last5
                  .slice()
                  .reverse()
                  .map((h) => (
                    <span key={h.id} title={(h.opponentName ?? '') + ' ' + h.score} className={`${CONDENSED} grid size-6 place-items-center rounded text-[12px] ${h.won ? 'bg-yellow-400 text-sky-950' : 'bg-rose-600 text-white'}`}>
                      {h.won ? 'В' : 'П'}
                    </span>
                  ))
              ) : (
                <span className="text-[13px] text-white/60">—</span>
              )}
            </span>
          </span>
        </span>
        {actions && <span className="flex flex-wrap items-center gap-2">{actions}</span>}
      </div>
    </section>
  );

  if (heroOnly) return <div className="hidden flex-col gap-3 p-3 md:flex" data-testid="profile-board">{stage}</div>;

  return (
    <div className="hidden flex-col gap-3 p-3 md:flex" data-testid="profile-board">
      {stage}
      <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <RatingBlock userId={userId} card={card} historyLink={!ownPage} />
        <section className={`flex flex-col gap-3 p-6 ${BOX}`} data-testid="profile-matches">
          <Title>Последние встречи</Title>
          {matches.length ? (
            <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
              {matches.slice(0, 4).map((m) => (
                <MatchCard key={m.id} m={m} me={r.name} avatar={avatar} />
              ))}
            </ul>
          ) : (
            <p className="m-0 py-4 text-[13px] text-white/60">Матчей ещё не было</p>
          )}
        </section>
      </div>
    </div>
  );
}
