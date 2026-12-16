'use client';

/* Профиль спортсмена на широком экране ✳ 17.12.2026 (решение владельца продукта: «образец — как есть»): точь-в-точь
   «NBA Player Profile — Stats Dashboard UI», Nixtio, dribbble.com/shots/27056095, шрифт кабинета без прописных; общей
   карточки с градиентом нет ✳ 17.12.2026 (просьба владельца продукта: «убрать внешнюю обёртку») — части стоят на узоре:
   - сверху слева — фигура спортсмена крупно, в пределах страницы;
   - посередине — шкала рейтинга (`RatingGauge`, образец — виджет «Risk score» ISMS Studios, dribbble.com/shots/27973475):
     до рейтинга лидера, метка соседа выше, сколько не хватает до следующего места, изменение за три месяца (у образца
     Nixtio здесь «звезда» показателей — снята ✳ 17.12.2026 по просьбе владельца продукта);
   - справа — имя двумя строками, регион, плитки «Победы» (красная), «Поражения» (стекло), «Доля побед» (белая) со
     значками и четыре плитки сведений (возраст, регион, место, рейтинг);
   - снизу — стеклянная панель: слева «Матчи» строками-полосами (дата, оба лица, счёт, итог, было, изменение, стало),
     справа вкладки «Все · Победы · Поражения» и карточки счёта (обе стороны, дата, крупный счёт, «В» красным и «П»
     белым под счётом).
   Отдельного графика у образца нет — изменение рейтинга видно в строках. Телефон — прежний столбец (`PlayerProfileView`). */

import { Gauge, Star, Trophy, Volleyball } from 'lucide-react';
import { useState, type ReactNode } from 'react';

import { num2, signed2, useRatingList, type useRatingCard } from '@/entities/rating';
import { placeholderFigure } from '@/shared/lib/figure';

import { RatingBlock } from './RatingBlock';

const MONTHS = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const dmy = (iso: string) => iso.slice(8, 10) + ' ' + (MONTHS[Number(iso.slice(5, 7)) - 1] ?? '') + ' ' + iso.slice(0, 4);

function ageOf(birthDate: string | null, birthYear: number | null): number | null {
  if (birthDate) {
    const b = new Date(birthDate);
    const now = new Date();
    return now.getFullYear() - b.getFullYear() - (now < new Date(now.getFullYear(), b.getMonth(), b.getDate()) ? 1 : 0);
  }
  return birthYear ? new Date().getFullYear() - birthYear : null;
}
const yearsWord = (n: number) => (n % 10 === 1 && n % 100 !== 11 ? 'год' : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? 'года' : 'лет');
const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0] ?? '')
    .join('')
    .toUpperCase();
const short = (n: string) => {
  const [f = '', g = ''] = n.split(/\s+/);
  return f + (g ? ' ' + g[0] + '.' : '');
};

/** Шкала рейтинга ✳ 17.12.2026 (просьба владельца продукта: «показатель — шкалой, по образцам»; образец — виджет
    «Risk score», «Ferrow: Investing App Widgets», ISMS Studios, dribbble.com/shots/27973475): золотая карточка,
    полукруг из частых делений от 0 до рейтинга лидера листа, закрашено до рейтинга спортсмена, красная точка — он сам,
    метка «до N-го» — рейтинг соседа выше; внизу — сколько не хватает до следующего места и изменение за три месяца.
    Лидер — первая строка листа, сосед — строка с местом на одно выше (лист тот же, по которому считается место:
    `all`, по убыванию рейтинга). */
function RatingGauge({ place, value, change }: { place: number; value: number; change: number }) {
  const leader = useRatingList({ all: true, sort: '-value', page: 1, pageSize: 1 });
  const next = useRatingList({ all: true, sort: '-value', page: Math.max(1, place - 1), pageSize: 1 });
  const top = leader.data?.results[0]?.value ?? value;
  const above = place > 1 ? (next.data?.results[0] ?? null) : null;
  const max = Math.max(top, value, 1);
  const C = 160;
  const R = 118;
  const N = 46;
  const pos = (v: number) => Math.PI + Math.PI * Math.max(0, Math.min(1, v / max));
  const pt = (a: number, r: number) => [C + r * Math.cos(a), 150 + r * Math.sin(a)] as const;
  const me = pt(pos(value), R + 10);
  const target = above ? pos(above.value) : null;
  return (
    <div className="flex w-full max-w-[380px] flex-col gap-2 rounded-3xl bg-yellow-400 p-5 text-sky-950 shadow-[0_24px_50px_color-mix(in_srgb,var(--color-yellow-400)_25%,transparent)]" data-testid="profile-gauge">
      <span className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-[14px] font-semibold">
          <Gauge size={16} /> Рейтинг
        </span>
        <span className="rounded-full border border-sky-950/25 px-2.5 py-0.5 text-[11px] font-semibold tracking-wide uppercase">
          Место {place}
        </span>
      </span>
      <div className="relative">
        <svg viewBox="0 0 320 168" className="w-full" aria-hidden>
          {Array.from({ length: N }, (_, k) => {
            const a = Math.PI + (Math.PI * k) / (N - 1);
            const on = a <= pos(value) + 0.0001;
            const [x1, y1] = pt(a, R - (k % 5 === 0 ? 26 : 18));
            const [x2, y2] = pt(a, R);
            return <line key={k} x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--color-sky-950)" strokeOpacity={on ? 1 : 0.22} strokeWidth={k % 5 === 0 ? 3 : 2} strokeLinecap="round" />;
          })}
          {target !== null && (
            <path d={`M ${pt(target, R + 6)[0]} ${pt(target, R + 6)[1]} l -6 -10 l 12 0 Z`} transform={`rotate(${(target * 180) / Math.PI + 90} ${pt(target, R + 6)[0]} ${pt(target, R + 6)[1]})`} fill="var(--color-sky-950)" />
          )}
          <circle cx={me[0]} cy={me[1]} r="7" fill="var(--color-rose-600)" stroke="var(--color-yellow-400)" strokeWidth="3" />
        </svg>
        {target !== null && above && (
          <span className="absolute -top-1 left-1/2 -translate-x-1/2 text-[11px] font-bold tracking-wide uppercase">до {place - 1}-го · {num2(above.value)}</span>
        )}
        <span className="absolute inset-x-0 -bottom-1 flex flex-col items-center">
          <span className="text-[42px] leading-none font-bold tabular-nums" data-testid="kpi-rating">{num2(value)}</span>
          <span className="text-[12px] font-medium opacity-75">из {num2(max)} у лидера</span>
        </span>
        <span className="absolute bottom-0 left-2 text-[10px] font-semibold tracking-wide uppercase opacity-60">0</span>
        <span className="absolute right-2 bottom-0 text-[10px] font-semibold tracking-wide uppercase opacity-60">лидер</span>
      </div>
      <span className="mt-1 flex items-center justify-between gap-2 border-t border-sky-950/15 pt-3 text-[13px]">
        <span className="font-medium" data-testid="profile-ladder-next">
          {above ? 'До ' + (place - 1) + '-го места' : 'Вы лидер листа'}
          <span className="ml-2 font-semibold text-sky-950/70 tabular-nums">{signed2(change)} за 3 мес</span>
        </span>
        {above && <span className="rounded-full bg-sky-950 px-3 py-1 text-[12px] font-bold text-yellow-400 tabular-nums">+{num2(Math.max(0.01, above.value - value))}</span>}
      </span>
    </div>
  );
}

/** Плитка со значком — «Победы · Поражения · Доля побед» образца. */
function IconTile({ icon, label, value, tone, testId }: { icon: ReactNode; label: string; value: ReactNode; tone: 'red' | 'glass' | 'light'; testId: string }) {
  const look =
    tone === 'red' ? 'bg-rose-500 text-white' : tone === 'light' ? 'bg-[var(--color-white)] text-violet-950' : 'border border-white/20 bg-white/15 text-white backdrop-blur-md';
  return (
    <span className={`flex flex-col items-center gap-1 rounded-2xl px-2 py-4 ${look}`} data-testid={testId}>
      {icon}
      <span className="mt-1 text-[12px] opacity-80">{label}</span>
      <span className="text-[26px] leading-none font-bold tabular-nums">{value}</span>
    </span>
  );
}

/** Плитка сведений — «Рост · Вес · Возраст · Страна» образца. */
function InfoTile({ label, value }: { label: string; value: ReactNode }) {
  return (
    <span className="flex min-w-0 flex-col items-center gap-1 rounded-2xl border border-white/15 bg-white/10 px-3 py-3.5 backdrop-blur-md">
      <span className="text-[12px] text-white/70">{label}</span>
      <span className="max-w-full truncate text-[16px] font-semibold text-white tabular-nums">{value}</span>
    </span>
  );
}

function Face({ name, src, mine = false, size = 'size-8' }: { name: string; src?: string | null; mine?: boolean; size?: string }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element -- фото учётки
    <img src={src} alt="" className={`${size} rounded-full object-cover object-top ring-2 ring-white/50`} />
  ) : (
    <span className={`${size} grid place-items-center rounded-full text-[11px] font-bold ring-2 ring-white/40 ${mine ? 'bg-rose-500 text-white' : 'bg-white/20 text-white'}`}>{initials(name)}</span>
  );
}

type Filter = 'all' | 'won' | 'lost';
const FILTERS: [Filter, string][] = [
  ['all', 'Все'],
  ['won', 'Победы'],
  ['lost', 'Поражения'],
];

export function ProfileBoard({ userId, card, avatar, actions, badge, heroOnly = false }: {
  userId: string;
  card: ReturnType<typeof useRatingCard>;
  avatar: string | null;
  /** Своя страница карточки — у образца ссылки «вся история» нет, проп оставлен вызывающим. */
  ownPage?: boolean;
  /** Кнопки под плитками («Изменить данные» своего профиля, действия тренера клуба). */
  actions?: ReactNode;
  /** Пометка над именем («Удалён из рейтинга …»). */
  badge?: ReactNode;
  /** Только верх карточки — блоки открываются своими страницами из меню. */
  heroOnly?: boolean;
}) {
  const [filter, setFilter] = useState<Filter>('all');
  const [more, setMore] = useState(4);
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
  const played = wins + losses;
  const share = played ? wins / played : null;
  const picked = matches.filter((m) => (filter === 'all' ? true : filter === 'won' ? m.won : !m.won));
  const cards = picked.slice(0, more);
  const count: Record<Filter, number> = { all: matches.length, won: matches.filter((m) => m.won).length, lost: matches.filter((m) => !m.won).length };
  const sharePct = share === null ? '—' : Math.round(share * 100) + '%';

  const top = (
    <div className="relative grid min-h-[430px] grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)_minmax(0,0.95fr)] gap-4">
      {/* Фигура — голова выходит за верхний край карточки, как у образца. */}
      <div className="relative -mb-8 min-h-[430px]">
        {/* eslint-disable-next-line @next/next/no-img-element -- снимок из хранилища или контур из `public` */}
        <img
          src={figure ?? placeholderFigure(userId, sex)}
          alt=""
          aria-hidden
          className={`absolute bottom-0 left-1/2 h-full max-h-[460px] w-auto max-w-full -translate-x-1/2 object-contain object-bottom ${figure ? 'drop-shadow-[0_24px_40px_rgb(0_0_0_/_.35)]' : 'opacity-40 brightness-0 invert'}`}
          data-testid="member-figure"
          data-photo={figure ? 'yes' : 'no'}
        />
      </div>
      {/* Посередине — шкала рейтинга: до лидера, метка соседа выше. */}
      <div className="relative flex flex-col items-center justify-center">
        {removed ? (
          <span className="text-[15px] text-white/70">Вне листа</span>
        ) : (
          <RatingGauge place={data.place} value={r.value} change={change3} />
        )}
      </div>
      {/* Справа — имя и плитки. */}
      <div className="flex min-w-0 flex-col items-center justify-center gap-4 pt-2 text-center">
        {badge}
        <h1 data-plain="" className="m-0 text-[42px] leading-[1.08] font-semibold tracking-tight text-white [overflow-wrap:anywhere]" data-testid="member-name">
          {rest.join(' ')}
          <br />
          {surname}
        </h1>
        <span className="grid w-full grid-cols-3 gap-2.5">
          <IconTile icon={<Trophy size={22} />} label="Победы" value={wins} tone="red" testId="kpi-wins" />
          <IconTile icon={<Volleyball size={22} />} label="Поражения" value={losses} tone="glass" testId="kpi-losses" />
          <IconTile icon={<Star size={22} />} label="Доля побед" value={sharePct} tone="light" testId="kpi-share" />
        </span>
        <span className="grid w-full grid-cols-2 gap-2.5">
          <InfoTile label="Возраст" value={years === null ? '—' : years + ' ' + yearsWord(years)} />
          <InfoTile label="Регион" value={r.region || '—'} />
          <InfoTile label="Место в листе" value={removed ? '—' : data.place + ' из ' + data.of} />
          <InfoTile label="Матчей" value={r.matchesPlayed} />
        </span>
        {actions && <span className="flex flex-wrap items-center justify-center gap-2">{actions}</span>}
      </div>
    </div>
  );

  const bottom = (
    <div className="relative z-10 grid grid-cols-[minmax(0,1.85fr)_minmax(0,1fr)] gap-4 rounded-3xl border border-white/20 bg-white/10 p-5 backdrop-blur-xl" data-testid="profile-matches">
      {/* Слева — динамика рейтинга ✳ 17.12.2026 (просьба владельца продукта: «сюда — график»); строки матчей сняты — те же
          матчи справа карточками счёта. */}
      <div className="flex min-w-0 flex-col gap-3 px-1">
        <span className="px-1 text-[14px] font-medium text-white">Динамика рейтинга</span>
        <RatingBlock userId={userId} card={card} historyLink={false} bare />
      </div>
      <div className="flex min-w-0 flex-col gap-2">
        <span className="flex items-center gap-4 px-1 text-[13px]" role="tablist">
          {FILTERS.map(([k, label]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={filter === k}
              onClick={() => {
                setFilter(k);
                setMore(4);
              }}
              className={'cursor-pointer rounded border-0 bg-transparent p-0 outline-none focus-visible:ring-2 focus-visible:ring-yellow-400 ' + (filter === k ? 'font-semibold text-white' : 'text-white/65 hover:text-white')}
            >
              {label} <span className="text-white/50 tabular-nums">{count[k]}</span>
            </button>
          ))}
        </span>
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {cards.length ? (
            cards.map((m) => {
              const [a, b] = m.score.split(':');
              return (
                <li key={m.id} className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 rounded-2xl bg-white/[0.12] px-3 py-3" data-testid="profile-match">
                  <span className="flex min-w-0 flex-col items-center gap-1">
                    <Face name={r.name} src={avatar} mine size="size-10" />
                    <span className="max-w-full truncate text-[12px] text-white">{short(r.name)}</span>
                  </span>
                  <span className="flex flex-col items-center gap-1">
                    <span className="text-[11px] text-white/65 tabular-nums">{dmy(m.occurredAt)}</span>
                    <span className="text-[28px] leading-none font-bold text-white tabular-nums">
                      {a} - {b}
                    </span>
                    <span className="flex gap-7">
                      <span className={`rounded-md px-3 text-[11px] font-semibold ${m.won ? 'bg-rose-500 text-white' : 'bg-[var(--color-white)] text-violet-950'}`}>{m.won ? 'В' : 'П'}</span>
                      <span className={`rounded-md px-3 text-[11px] font-semibold ${m.won ? 'bg-[var(--color-white)] text-violet-950' : 'bg-rose-500 text-white'}`}>{m.won ? 'П' : 'В'}</span>
                    </span>
                  </span>
                  <span className="flex min-w-0 flex-col items-center gap-1">
                    <Face name={m.opponentName ?? '—'} size="size-10" />
                    <span className="max-w-full truncate text-[12px] text-white">{short(m.opponentName ?? '—')}</span>
                  </span>
                </li>
              );
            })
          ) : (
            <li className="px-1 py-4 text-[13px] text-white/70">Нет таких матчей</li>
          )}
        </ul>
        {picked.length > cards.length && (
          <button
            type="button"
            onClick={() => setMore((n) => n + 4)}
            className="cursor-pointer rounded-2xl border border-white/20 bg-white/10 py-2.5 text-[13px] font-semibold text-white outline-none hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-yellow-400"
            data-testid="profile-matches-more"
          >
            Показать ещё · {picked.length - cards.length}
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="hidden p-3 md:block" data-testid="profile-board">
      {/* Без общей обёртки ✳ 17.12.2026 (просьба владельца продукта): верх и панель матчей стоят на узоре оболочки сами. */}
      <section className="relative isolate flex flex-col gap-4" data-testid="member-hero" data-danger={removed ? 'yes' : undefined}>
        {top}
        {!heroOnly && bottom}
      </section>
    </div>
  );
}
