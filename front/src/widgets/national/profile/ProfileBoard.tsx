'use client';

/* Профиль спортсмена на широком экране ✳ 17.12.2026 (решение владельца продукта: «образец — как есть»): точь-в-точь
   «NBA Player Profile — Stats Dashboard UI», Nixtio, dribbble.com/shots/27056095, шрифт кабинета без прописных; общей
   карточки с градиентом нет ✳ 17.12.2026 (просьба владельца продукта: «убрать внешнюю обёртку») — части стоят на узоре:
   - сверху слева — фигура спортсмена крупно, в пределах страницы;
   - средней колонки нет ✳ 17.12.2026 (решение владельца продукта): «звезда», шкала, лестница и сетка активности
     перепробованы и сняты; сцена — фигура и плитки;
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
import { CONDENSED } from '@/shared/ui/SiteKit';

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

/** Плитка со значком — «Победы · Поражения · Доля побед» образца, в стиле платформы ✳ 17.12.2026 (решение владельца
    продукта: «по стилю платформы»): стекло, число узкой прописной гарнитурой главной, цвет смысла — золото у побед, красный
    у поражений; у доли — полоса. */
function IconTile({ icon, label, value, tone, share, testId }: { icon: ReactNode; label: string; value: ReactNode; tone: 'gold' | 'red' | 'white'; share?: number | null; testId: string }) {
  const ink = tone === 'gold' ? 'text-yellow-400' : tone === 'red' ? 'text-rose-400' : 'text-white';
  return (
    <span className="flex flex-col items-center gap-1 rounded-2xl glass px-2 py-4" data-testid={testId}>
      <span className={ink}>{icon}</span>
      <span className={`${CONDENSED} mt-1 text-[12px] text-white/70`}>{label}</span>
      <span className={`${CONDENSED} text-[34px] leading-none tabular-nums ${ink}`}>{value}</span>
      {share !== undefined && (
        <span className="mt-1.5 h-1 w-3/4 overflow-hidden rounded-full bg-white/15">
          <span className="block h-full rounded-full bg-yellow-400" style={{ width: Math.round((share ?? 0) * 100) + '%' }} />
        </span>
      )}
    </span>
  );
}

/** Плитка сведений — «Рост · Вес · Возраст · Страна» образца, стеклом и узкой гарнитурой. */
function InfoTile({ label, value }: { label: string; value: ReactNode }) {
  return (
    <span className="flex min-w-0 flex-col items-center gap-1 rounded-2xl glass px-3 py-3.5">
      <span className={`${CONDENSED} text-[12px] text-white/60`}>{label}</span>
      <span className={`${CONDENSED} max-w-full truncate text-[20px] text-white tabular-nums`}>{value}</span>
    </span>
  );
}

function Face({ name, src, mine = false, size = 'size-8' }: { name: string; src?: string | null; mine?: boolean; size?: string }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element -- фото учётки
    <img src={src} alt="" className={`${size} rounded-full object-cover object-top ring-2 ring-white/50`} />
  ) : (
    <span className={`${size} grid place-items-center rounded-full text-[11px] font-bold ring-2 ring-white/40 ${mine ? 'bg-yellow-400 text-sky-950' : 'bg-white/20 text-white'}`}>{initials(name)}</span>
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
  const wins = r.wins ?? 0;
  const losses = r.losses ?? 0;
  const played = wins + losses;
  const share = played ? wins / played : null;
  const picked = matches.filter((m) => (filter === 'all' ? true : filter === 'won' ? m.won : !m.won));
  const cards = picked.slice(0, more);
  const count: Record<Filter, number> = { all: matches.length, won: matches.filter((m) => m.won).length, lost: matches.filter((m) => !m.won).length };
  const sharePct = share === null ? '—' : Math.round(share * 100) + '%';

  const top = (
    <div className="relative grid min-h-[430px] grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-6">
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
      {/* Справа — имя и плитки. */}
      <div className="flex min-w-0 flex-col items-center justify-center gap-4 pt-2 text-center">
        {badge}
        <h1 data-plain="" className={`${CONDENSED} m-0 text-[52px] leading-[0.95] text-white [overflow-wrap:anywhere]`} data-testid="member-name">
          {rest.join(' ')}
          <br />
          {surname}
        </h1>
        <span className="grid w-full grid-cols-3 gap-2.5">
          <IconTile icon={<Trophy size={22} />} label="Победы" value={wins} tone="gold" testId="kpi-wins" />
          <IconTile icon={<Volleyball size={22} />} label="Поражения" value={losses} tone="red" testId="kpi-losses" />
          <IconTile icon={<Star size={22} />} label="Доля побед" value={sharePct} tone="white" share={share} testId="kpi-share" />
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
                      <span className={`rounded-md px-3 text-[11px] font-semibold ${m.won ? 'bg-yellow-400 text-sky-950' : 'bg-rose-600 text-white'}`}>{m.won ? 'В' : 'П'}</span>
                      <span className={`rounded-md px-3 text-[11px] font-semibold ${m.won ? 'bg-rose-600 text-white' : 'bg-yellow-400 text-sky-950'}`}>{m.won ? 'П' : 'В'}</span>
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
