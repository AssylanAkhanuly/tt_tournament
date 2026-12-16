'use client';

/* Профиль спортсмена на широком экране ✳ 17.12.2026 (просьба владельца продукта: «страницу профиля — целиком заново») —
   языком главной сайта (`shared/ui/SiteKit`), отдельными контейнерами на узоре оболочки:
   - шапка — как карточка «Наши игроки» главной: фамилия фоном по строкам, фигура (снимок или контур своего пола), имя
     узкой прописными, рейтинг и место в листе крупными золотыми цифрами, изменение за три месяца, регион и возраст;
   - рядом — «Форма» (последние десять матчей клетками: победа золотом, поражение красным) и «Матчи» (сколько сыграно,
     победы и поражения, доля побед полосой);
   - ниже — динамика рейтинга (`RatingBlock`) и «Последние встречи» карточками (дата, итог, соперник, счёт, турнир,
     изменение рейтинга).
   Прежний вид (шапка во всю ширину, четыре карточки с мини-графиками, таблица истории) снят. Телефон — прежний столбец
   (`PlayerProfileView`). Данные — та же рейтинговая карточка; три месяца — окно наше, как у `Kpis`. */

import type { ReactNode } from 'react';

import { num2, signed2, type RatingEntry, type useRatingCard } from '@/entities/rating';
import { placeholderFigure } from '@/shared/lib/figure';
import { CONDENSED, Tag } from '@/shared/ui/SiteKit';

import { RatingBlock } from './RatingBlock';

const BOX = 'rounded-3xl glass';
const MONTHS = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const dayMonth = (iso: string) => Number(iso.slice(8, 10)) + ' ' + (MONTHS[Number(iso.slice(5, 7)) - 1] ?? '');

/** Слово по строкам: поровну, не больше четырёх букв в строке (как фон карточек игроков главной). */
function chunks(word: string, most = 4): string[] {
  const lines = Math.max(1, Math.ceil(word.length / most));
  const size = Math.ceil(word.length / lines);
  return Array.from({ length: lines }, (_, i) => word.slice(i * size, (i + 1) * size)).filter(Boolean);
}

function ageOf(birthDate: string | null, birthYear: number | null): number | null {
  if (birthDate) {
    const b = new Date(birthDate);
    const now = new Date();
    return now.getFullYear() - b.getFullYear() - (now < new Date(now.getFullYear(), b.getMonth(), b.getDate()) ? 1 : 0);
  }
  return birthYear ? new Date().getFullYear() - birthYear : null;
}

const yearsWord = (n: number) => (n % 10 === 1 && n % 100 !== 11 ? 'год' : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? 'года' : 'лет');

/** Подпись части — золотой узкой прописными, как заголовки блоков главной. */
const Title = ({ children }: { children: ReactNode }) => <h2 className={`${CONDENSED} m-0 text-[22px] leading-none text-yellow-400`}>{children}</h2>;

/** Крупное число с подписью — рейтинг, место, матчи. */
function Big({ value, label, tone = 'text-yellow-400', size = 'text-[56px]' }: { value: ReactNode; label: ReactNode; tone?: string; size?: string }) {
  return (
    <span className="flex flex-col">
      <span className={`${CONDENSED} ${size} leading-none tabular-nums ${tone}`}>{value}</span>
      <span className={`${CONDENSED} mt-1 text-[13px] text-white/70`}>{label}</span>
    </span>
  );
}

function MatchRow({ m }: { m: RatingEntry }) {
  const [a, b] = m.score.split(':');
  return (
    <li className="flex items-center gap-4 border-t border-white/10 py-3 first:border-t-0" data-testid="profile-match">
      <span className="flex w-14 shrink-0 flex-col">
        <span className={`${CONDENSED} text-[15px] text-white/80`}>{dayMonth(m.occurredAt)}</span>
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className={`${CONDENSED} truncate text-[17px] text-white`}>{m.opponentName ?? '—'}</span>
        <span className="truncate text-[12px] text-white/60">{m.tournamentName ?? m.kindLabel}</span>
      </span>
      <span className={`${CONDENSED} text-[28px] leading-none tabular-nums ${m.won ? 'text-yellow-400' : 'text-rose-400'}`}>
        {a}:{b}
      </span>
      <span className="flex w-20 shrink-0 flex-col items-end gap-1">
        <Tag tone={m.won ? 'gold' : 'red'}>{m.won ? 'Победа' : 'Поражение'}</Tag>
        <span className={'text-[12px] tabular-nums ' + (m.delta >= 0 ? 'text-emerald-300' : 'text-rose-300')}>{signed2(m.delta)}</span>
      </span>
    </li>
  );
}

export function ProfileBoard({ userId, card, avatar, ownPage, actions, badge, heroOnly = false }: {
  userId: string;
  card: ReturnType<typeof useRatingCard>;
  avatar: string | null;
  ownPage: boolean;
  /** Кнопки в шапке («Изменить данные» своего профиля, действия тренера клуба). */
  actions?: ReactNode;
  /** Пометка над именем («Удалён из рейтинга …»). */
  badge?: ReactNode;
  /** Только шапка — блоки открываются своими страницами из меню. */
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
  const last10 = matches.slice(0, 10).reverse();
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
  const share = wins + losses ? Math.round((wins / (wins + losses)) * 100) : null;
  const played3 = matches.filter((h) => h.occurredAt.slice(0, 10) >= from3).length;

  const hero = (
    <section
      className={
        'relative isolate flex min-h-[400px] flex-col justify-end overflow-hidden rounded-3xl p-8 ' +
        (removed ? 'bg-[linear-gradient(160deg,var(--color-rose-700),var(--color-sky-950))]' : 'bg-[linear-gradient(160deg,var(--color-sky-600),var(--color-sky-900))]')
      }
      data-testid="member-hero"
      data-danger={removed ? 'yes' : undefined}
    >
      <span aria-hidden className={`${CONDENSED} pointer-events-none absolute top-6 right-0 -z-10 flex w-[60%] flex-col items-center gap-3 text-[150px] leading-none text-white/[0.07]`}>
        {chunks(surname.toUpperCase()).map((c, i) => (
          <span key={i}>{c}</span>
        ))}
      </span>
      {/* eslint-disable-next-line @next/next/no-img-element -- снимок из хранилища или контур из `public` */}
      <img
        src={figure ?? placeholderFigure(userId, sex)}
        alt=""
        aria-hidden
        className={`absolute right-[5%] bottom-0 -z-10 h-[94%] w-auto max-w-[46%] object-contain object-bottom ${figure ? '' : 'opacity-30 brightness-0 invert'}`}
        data-testid="member-figure"
        data-photo={figure ? 'yes' : 'no'}
      />
      <span aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,color-mix(in_srgb,var(--color-sky-950)_70%,transparent)_0%,transparent_62%)]" />
      <div className="flex max-w-[56%] flex-col gap-5">
        <span className="flex flex-wrap items-center gap-3">
          {badge ?? <Tag tone={r.status === 'active' ? 'gold' : 'red'}>{r.statusLabel}</Tag>}
          {avatar && (
            // eslint-disable-next-line @next/next/no-img-element -- фото учётки
            <img src={avatar} alt="" className="size-10 rounded-full object-cover object-top ring-2 ring-white/70" data-testid="member-photo" data-photo="yes" />
          )}
        </span>
        <h1 className="m-0 flex flex-col" data-testid="member-name">
          <span className={`${CONDENSED} text-[20px] leading-none text-white/80`}>{rest.join(' ')}</span>
          <span className={`${CONDENSED} text-[68px] leading-[0.9] text-white [overflow-wrap:anywhere]`}>{surname}</span>
        </h1>
        <span className="flex flex-wrap items-end gap-x-10 gap-y-4">
          <Big
            value={num2(r.value)}
            label={
              <>
                Рейтинг · <span className={change3 >= 0 ? 'text-emerald-300' : 'text-rose-300'}>{signed2(change3)}</span> за 3 мес
              </>
            }
          />
          {!removed && <Big value={'№' + data.place} label={'из ' + data.of} />}
          {years !== null && <Big value={years} label={yearsWord(years)} tone="text-white" size="text-[40px]" />}
          {r.region && <Big value={r.region} label="Регион" tone="text-white" size="text-[28px]" />}
        </span>
        {actions && <span className="flex flex-wrap items-center gap-2">{actions}</span>}
      </div>
    </section>
  );

  if (heroOnly) return <div className="hidden flex-col gap-3 p-3 md:flex" data-testid="profile-board">{hero}</div>;

  return (
    <div className="hidden flex-col gap-3 p-3 md:flex" data-testid="profile-board">
      <div className="grid gap-3 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        {hero}
        <div className="grid gap-3 max-xl:grid-cols-2">
          <section className={`flex flex-col gap-4 p-6 ${BOX}`} data-testid="kpi-form">
            <span className="flex items-baseline justify-between gap-3">
              <Title>Форма</Title>
              <span className={`${CONDENSED} text-[15px] text-white/70`}>
                {last10.length ? `${last10.filter((h) => h.won).length} из ${last10.length}` : '—'}
              </span>
            </span>
            <span className="flex flex-wrap gap-1.5" aria-label="Последние матчи: старые слева">
              {last10.length ? (
                last10.map((h) => (
                  <span
                    key={h.id}
                    title={(h.opponentName ?? '') + ' ' + h.score}
                    className={`${CONDENSED} grid size-9 place-items-center rounded text-[15px] ${h.won ? 'bg-yellow-400 text-sky-950' : 'bg-rose-600 text-white'}`}
                  >
                    {h.won ? 'В' : 'П'}
                  </span>
                ))
              ) : (
                <span className="text-[13px] text-white/60">Матчей ещё не было</span>
              )}
            </span>
          </section>
          <section className={`flex flex-col gap-4 p-6 ${BOX}`} data-testid="kpi-matches">
            <Title>Матчи</Title>
            <span className="flex flex-wrap items-end gap-x-8 gap-y-3">
              <Big value={r.matchesPlayed} label={'матчей · ' + played3 + ' за 3 мес'} tone="text-white" size="text-[44px]" />
              <Big value={wins} label="побед" size="text-[44px]" />
              <Big value={losses} label="поражений" tone="text-rose-400" size="text-[44px]" />
            </span>
            <span className="flex flex-col gap-1.5" data-testid="kpi-share">
              <span className="flex justify-between text-[12px] text-white/70">
                <span>Доля побед</span>
                <span className="tabular-nums">{share === null ? '—' : share + ' %'}</span>
              </span>
              <span className="h-2 overflow-hidden rounded-full bg-white/10">
                <span className="block h-full rounded-full bg-yellow-400" style={{ width: (share ?? 0) + '%' }} />
              </span>
            </span>
          </section>
        </div>
      </div>
      <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <RatingBlock userId={userId} card={card} historyLink={!ownPage} />
        <section className={`flex flex-col gap-2 p-6 ${BOX}`} data-testid="profile-matches">
          <Title>Последние встречи</Title>
          {matches.length ? (
            <ul className="m-0 list-none p-0">
              {matches.slice(0, 6).map((m) => (
                <MatchRow key={m.id} m={m} />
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
