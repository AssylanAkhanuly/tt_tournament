'use client';

/* Профиль спортсмена на широком экране ✳ 17.12.2026 (решение владельца продукта: «образец — как есть»): точь-в-точь
   «NBA Player Profile — Stats Dashboard UI», Nixtio, dribbble.com/shots/27056095 — одна большая карточка с градиентом
   образца (малиновый → фиолетовый → синий), шрифт кабинета без прописных:
   - сверху слева — фигура спортсмена крупно, голова выходит за верхний край карточки;
   - посередине — «звезда» показателей (шесть лучей по кругу, сглаженная линия) поверх тонких колец, в центре место в
     листе крупной бледной цифрой (у образца — номер на майке); подписи лучей — рейтинг, матчей, побед, поражений,
     доля побед, изменение за три месяца. Длина луча — доля от предела: рейтинг из 100, матчи из 50, победы и поражения
     из числа матчей, доля побед — как есть, изменение — ±2 вокруг середины; пределы наши (у образца — свои шкалы
     баскетбола), подлежат утверждению;
   - справа — имя двумя строками, регион, плитки «Победы» (красная), «Поражения» (стекло), «Доля побед» (белая) со
     значками и четыре плитки сведений (возраст, регион, место, рейтинг);
   - снизу — стеклянная панель: слева «Матчи» строками-полосами (дата, оба лица, счёт, итог, было, изменение, стало),
     справа вкладки «Все · Победы · Поражения» и карточки счёта (обе стороны, дата, крупный счёт, «В» красным и «П»
     белым под счётом).
   Отдельного графика у образца нет — изменение рейтинга видно в строках. Телефон — прежний столбец (`PlayerProfileView`). */

import { Star, Trophy, Volleyball } from 'lucide-react';
import { useState, type ReactNode } from 'react';

import { num2, signed2, type useRatingCard } from '@/entities/rating';
import { placeholderFigure } from '@/shared/lib/figure';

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

/** Сглаженная замкнутая линия через точки (Катмулл — Ром → кубические кривые). */
function smoothPath(pts: [number, number][]): string {
  const n = pts.length;
  let d = `M ${pts[0][0]} ${pts[0][1]}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C ${c1[0]} ${c1[1]}, ${c2[0]} ${c2[1]}, ${p2[0]} ${p2[1]}`;
  }
  return d + ' Z';
}

/** «Звезда» образца: луч на показатель (доля 0…1), между лучами — впадина. */
function StarRadar({ values, center }: { values: number[]; center: ReactNode }) {
  const C = 160;
  const R = 150;
  const pts: [number, number][] = [];
  values.forEach((v, i) => {
    const a = ((i * 360) / values.length - 90) * (Math.PI / 180);
    const b = (((i + 0.5) * 360) / values.length - 90) * (Math.PI / 180);
    const r = R * (0.66 + 0.3 * Math.max(0, Math.min(1, v)));
    pts.push([C + r * Math.cos(a), C + r * Math.sin(a)]);
    pts.push([C + R * 0.6 * Math.cos(b), C + R * 0.6 * Math.sin(b)]);
  });
  return (
    <div className="relative size-[320px]">
      <svg viewBox="0 0 320 320" className="absolute inset-0 size-full" aria-hidden>
        {[0.35, 0.65, 0.95].map((k) => (
          <circle key={k} cx={C} cy={C} r={R * k} fill="none" stroke="color-mix(in srgb, white 12%, transparent)" strokeWidth="1" />
        ))}
        <path d={smoothPath(pts)} fill="none" stroke="var(--color-rose-500)" strokeWidth="2.5" strokeLinejoin="round" />
      </svg>
      <span className="absolute inset-0 grid place-items-center">{center}</span>
    </div>
  );
}

/** Подпись луча — как у образца: мелкая подпись, под ней число. */
function RayLabel({ label, value, className, testId }: { label: string; value: ReactNode; className: string; testId?: string }) {
  return (
    <span className={`absolute flex flex-col items-center text-center ${className}`} data-testid={testId}>
      <span className="text-[12px] text-white/70">{label}</span>
      <span className="text-[17px] leading-tight font-semibold text-white tabular-nums">{value}</span>
    </span>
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
const ROW = 'grid grid-cols-[1.1fr_0.9fr_0.8fr_0.9fr_0.7fr_0.7fr_0.7fr] gap-2';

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
  const [newest, setNewest] = useState(true);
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
  const rows = newest ? matches : matches.slice().reverse();
  const cards = matches.filter((m) => (filter === 'all' ? true : filter === 'won' ? m.won : !m.won)).slice(0, 6);
  const sharePct = share === null ? '—' : Math.round(share * 100) + '%';

  const top = (
    <div className="relative grid min-h-[430px] grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)_minmax(0,0.95fr)] gap-4">
      {/* Фигура — голова выходит за верхний край карточки, как у образца. */}
      <div className="relative -mt-16">
        {/* eslint-disable-next-line @next/next/no-img-element -- снимок из хранилища или контур из `public` */}
        <img
          src={figure ?? placeholderFigure(userId, sex)}
          alt=""
          aria-hidden
          className={`absolute bottom-0 left-[46%] h-[112%] w-auto max-w-none -translate-x-1/2 object-contain object-bottom ${figure ? 'drop-shadow-[0_24px_40px_rgb(0_0_0_/_.35)]' : 'opacity-40 brightness-0 invert'}`}
          data-testid="member-figure"
          data-photo={figure ? 'yes' : 'no'}
        />
      </div>
      {/* Посередине — звезда показателей и место в листе бледной цифрой. */}
      <div className="relative grid place-items-center">
        <StarRadar
          values={[(r.value ?? 0) / 100, Math.min(1, r.matchesPlayed / 50), played ? wins / played : 0, played ? losses / played : 0, share ?? 0, 0.5 + Math.max(-1, Math.min(1, change3 / 2)) / 2]}
          center={
            <span className="text-[130px] leading-none font-bold text-white/15 tabular-nums" data-testid="member-place">
              {removed ? '—' : data.place}
            </span>
          }
        />
        <RayLabel label="Рейтинг" value={num2(r.value)} className="top-0 left-1/2 -translate-x-1/2" testId="kpi-rating" />
        <RayLabel label="Матчей" value={r.matchesPlayed} className="top-[18%] right-[2%]" testId="kpi-matches" />
        <RayLabel label="Побед" value={wins} className="right-[2%] bottom-[22%]" />
        <RayLabel label="Поражений" value={losses} className="bottom-0 left-1/2 -translate-x-1/2" />
        <RayLabel label="Доля побед" value={sharePct} className="bottom-[22%] left-[2%]" />
        <RayLabel label="За 3 мес" value={signed2(change3)} className="top-[18%] left-[2%]" />
      </div>
      {/* Справа — имя и плитки. */}
      <div className="flex min-w-0 flex-col items-center justify-center gap-4 pt-2 text-center">
        {badge}
        <h1 data-plain="" className="m-0 text-[42px] leading-[1.08] font-semibold tracking-tight text-white [overflow-wrap:anywhere]" data-testid="member-name">
          {rest.join(' ')}
          <br />
          {surname}
        </h1>
        <span className="flex items-center gap-2 text-[15px] text-white/90">
          {/* eslint-disable-next-line @next/next/no-img-element -- знак QTT */}
          <img src="/icon.svg" alt="" className="size-6 rounded-md" />
          {r.region || 'Регион не указан'} · {r.statusLabel}
        </span>
        <span className="grid w-full grid-cols-3 gap-2.5">
          <IconTile icon={<Trophy size={22} />} label="Победы" value={wins} tone="red" testId="kpi-wins" />
          <IconTile icon={<Volleyball size={22} />} label="Поражения" value={losses} tone="glass" testId="kpi-losses" />
          <IconTile icon={<Star size={22} />} label="Доля побед" value={sharePct} tone="light" testId="kpi-share" />
        </span>
        <span className="grid w-full grid-cols-2 gap-2.5">
          <InfoTile label="Возраст" value={years === null ? '—' : years + ' ' + yearsWord(years)} />
          <InfoTile label="Регион" value={r.region || '—'} />
          <InfoTile label="Место в листе" value={removed ? '—' : data.place + ' из ' + data.of} />
          <InfoTile label="Рейтинг" value={num2(r.value)} />
        </span>
        {actions && <span className="flex flex-wrap items-center justify-center gap-2">{actions}</span>}
      </div>
    </div>
  );

  const bottom = (
    <div className="relative z-10 grid grid-cols-[minmax(0,1.85fr)_minmax(0,1fr)] gap-4 rounded-3xl border border-white/20 bg-white/10 p-5 backdrop-blur-xl" data-testid="profile-matches">
      <div className="flex min-w-0 flex-col gap-2">
        <span className="flex items-center justify-between px-2">
          <span className="text-[14px] font-medium text-white">Матчи</span>
          <button type="button" onClick={() => setNewest((v) => !v)} className="cursor-pointer border-0 bg-transparent text-[13px] text-white/90">
            {newest ? 'Сначала новые' : 'Сначала старые'} ▾
          </button>
        </span>
        <span className={`${ROW} px-5 text-[12px] text-white/70`}>
          <span>Дата</span>
          <span>Матч</span>
          <span>Счёт</span>
          <span>Итог</span>
          <span className="text-right">Было</span>
          <span className="text-right">Изм.</span>
          <span className="text-right">Стало</span>
        </span>
        <ul className="m-0 flex max-h-[268px] list-none flex-col gap-1.5 overflow-y-auto p-0 [scrollbar-width:none]">
          {rows.length ? (
            rows.map((m) => (
              <li
                key={m.id}
                className={`${ROW} items-center rounded-2xl bg-white/[0.12] px-5 py-2.5 text-[14px] text-white transition hover:bg-white/25`}
                title={(m.tournamentName ?? '') + (m.opponentName ? ' · ' + m.opponentName : '')}
                data-testid="profile-match-row"
              >
                <span className="tabular-nums">{dmy(m.occurredAt)}</span>
                <span className="flex items-center gap-1.5">
                  <Face name={r.name} src={avatar} mine size="size-7" />
                  <Face name={m.opponentName ?? '—'} size="size-7" />
                </span>
                <span className="tabular-nums">{m.score}</span>
                <span>{m.won ? 'Победа' : 'Поражение'}</span>
                <span className="text-right tabular-nums">{num2(m.before)}</span>
                <span className={'text-right tabular-nums ' + (m.delta >= 0 ? 'text-emerald-300' : 'text-rose-300')}>{signed2(m.delta)}</span>
                <span className="text-right tabular-nums">{num2(m.after)}</span>
              </li>
            ))
          ) : (
            <li className="px-5 py-4 text-[13px] text-white/70">Матчей ещё не было</li>
          )}
        </ul>
      </div>
      <div className="flex min-w-0 flex-col gap-2">
        <span className="flex items-center gap-4 px-1 text-[13px]" role="tablist">
          {FILTERS.map(([k, label]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={filter === k}
              onClick={() => setFilter(k)}
              className={'cursor-pointer border-0 bg-transparent p-0 ' + (filter === k ? 'font-semibold text-white' : 'text-white/65 hover:text-white')}
            >
              {label}
            </button>
          ))}
        </span>
        <ul className="m-0 flex max-h-[300px] list-none flex-col gap-2 overflow-y-auto p-0 [scrollbar-width:none]">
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
      </div>
    </div>
  );

  return (
    <div className="hidden p-3 pt-16 md:block" data-testid="profile-board">
      <section
        className={
          'relative isolate flex flex-col gap-4 rounded-[28px] p-5 shadow-[0_30px_60px_color-mix(in_srgb,black_35%,transparent)] ' +
          (removed
            ? 'bg-[linear-gradient(135deg,var(--color-rose-700),var(--color-violet-800)_55%,var(--color-sky-900))]'
            : 'bg-[radial-gradient(120%_90%_at_10%_10%,var(--color-fuchsia-500),transparent_55%),radial-gradient(90%_80%_at_95%_0%,var(--color-blue-500),transparent_60%),linear-gradient(135deg,var(--color-violet-600),var(--color-indigo-700))]')
        }
        data-testid="member-hero"
        data-danger={removed ? 'yes' : undefined}
      >
        {top}
        {!heroOnly && bottom}
      </section>
    </div>
  );
}
