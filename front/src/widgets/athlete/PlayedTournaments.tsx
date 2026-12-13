'use client';

/* «Турниры» спортсмена ✳ (13.12.2026, просьбы владельца продукта; образец — экран «Matches» с Pinterest, pin
   1018869115670095846). Вкладка нижней панели кабинета спортсмена. Перенос образца на наши данные:

   - «Live Matches» → «Последние турниры»: карточки лентой вбок; фон карточки — снимок турнира (`tournamentPhoto`, тот
     же, что баннер страницы турнира) с тёмной шторкой снизу; в углу — таблетка с датой и точка (знак изменения
     рейтинга: зелёная — вырос, красная — упал); соперники турнира группой аватаров (до трёх кругов внахлёст и «+N»,
     приём AvatarGroup из документации HeroUI — в v3 отдельного компонента нет); «Победы N» и «Поражения N»;
   - «‹ 📅 Today ›» с линиями по сторонам → «Последние матчи» и сезон «‹ 📅 2026 ›» — календарный год;
   - строки матчей без разделителей: два наложенных круга, «A VS B» жирным, дата и турнир серым, счёт справа —
     у нас: свой аватар и аватар соперника, «Я VS Соперник» (фамилия и инициалы), «20 дек, Кубок Алматы», счёт со
     своей стороны «3 - 1».

   Карточка и строка открывают турнир. Данные — те же, что у «Аналитики» (`useAnalytics`, вся история одним запросом:
   турниры с `field`, матчи с соперником); экран их только раскладывает, сезон — год даты. Места в турнире в данных
   нет — не показываем. */

import { Avatar, Spinner } from '@heroui/react';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useAnalytics, type AnalyticsMatch, type AnalyticsTournament, type TournamentField } from '@/entities/rating';
import { tournamentPhoto } from '@/entities/tournament';
import { placeholderFigure } from '@/shared/lib/figure';
import { shortName } from '@/shared/lib/name';
import { BrandBand } from '@/shared/ui/BrandBand';

const MONTHS = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const dayMonth = (iso: string) => Number(iso.slice(8, 10)) + ' ' + (MONTHS[Number(iso.slice(5, 7)) - 1] ?? '');

type Person = { id: string; name: string; avatar: string | null; sex?: string | null };

/** Аватар HeroUI: снимок, а без него — лицо фигуры-заглушки своего пола на сером, как у `PersonAvatar`. */
function Face({ p, className }: { p: Person; className: string }) {
  return (
    <Avatar size="sm" className={className + (p.avatar ? '' : ' bg-neutral-300')}>
      <Avatar.Image src={p.avatar ?? placeholderFigure(p.id, p.sex)} alt={p.name} className={p.avatar ? 'object-cover' : 'origin-top scale-[1.2] object-cover object-top'} />
      <Avatar.Fallback>{p.name.slice(0, 1)}</Avatar.Fallback>
    </Avatar>
  );
}

/** Соперники турнира группой: до трёх кругов внахлёст, последним — «+N», сколько игроков не показано; при двух и
 *  больше соперниках «+N» есть всегда ✳ (13.12.2026, просьба владельца продукта). */
const FACES = 3;
function FieldAvatars({ field }: { field: TournamentField }) {
  const shown = field.people.slice(0, field.count > 1 ? Math.min(FACES, field.count - 1) : field.count);
  const rest = field.count - shown.length;
  const ring = 'size-9 shrink-0 ring-2 ring-white';
  return (
    <span className="flex shrink-0 -space-x-3" data-testid="played-field" data-count={field.count}>
      {shown.map((p) => (
        <Face key={p.id} p={p} className={ring} />
      ))}
      {rest > 0 && (
        <Avatar size="sm" className={ring} data-testid="played-field-more">
          <Avatar.Fallback className="bg-brand-100 text-[11px] font-bold text-brand-700">+{rest}</Avatar.Fallback>
        </Avatar>
      )}
    </span>
  );
}

function RecentCard({ t: tr, href }: { t: AnalyticsTournament; href: string }) {
  const { t } = useTranslation();
  const tt = tr;
  return (
    <Link
      href={href}
      className="relative isolate flex h-48 w-44 shrink-0 snap-start flex-col justify-between overflow-hidden rounded-3xl p-4 text-white shadow-sm"
      data-testid="played-recent"
      data-tournament={tt.id}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- снимок турнира из `public` */}
      <img src={tournamentPhoto(tt.id)} alt="" className="absolute inset-0 -z-10 size-full object-cover" />
      <span aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,color-mix(in_srgb,var(--color-brand-950)_25%,transparent)_0%,color-mix(in_srgb,var(--color-brand-950)_85%,transparent)_100%)]" />
      <span className="flex items-center justify-between">
        <span className="rounded-full bg-shell-page px-2.5 py-0.5 text-[11px] font-semibold text-brand-900 tabular-nums">{dayMonth(tt.date)}</span>
        <span className={'size-2 rounded-full ring-2 ring-white/70 ' + (tt.delta > 0 ? 'bg-green-500' : tt.delta < 0 ? 'bg-red-500' : 'bg-neutral-400')} aria-hidden />
      </span>
      <span className="flex flex-col gap-2">
        <FieldAvatars field={tt.field} />
        <span className="flex flex-col gap-0.5 text-[13px] font-semibold">
          <span className="line-clamp-1">{tt.name}</span>
          <span className="flex justify-between text-white/85">
            <span>{t('wins_label')}</span>
            <span className="tabular-nums">{tt.wins}</span>
          </span>
          <span className="flex justify-between text-white/85">
            <span>{t('losses_label')}</span>
            <span className="tabular-nums">{tt.losses}</span>
          </span>
        </span>
      </span>
    </Link>
  );
}

function MatchRow({ m, me, href }: { m: AnalyticsMatch; me: Person; href: string | null }) {
  const [mine, theirs] = m.score.split(':');
  const body = (
    <>
      <span className="flex shrink-0 -space-x-2.5">
        <Face p={me} className="size-9 ring-2 ring-shell-page" />
        {m.opponent ? (
          <Face p={m.opponent} className="size-9 ring-2 ring-shell-page" />
        ) : (
          <Avatar size="sm" className="size-9 ring-2 ring-shell-page">
            <Avatar.Fallback>?</Avatar.Fallback>
          </Avatar>
        )}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-[14px] font-bold">
          {shortName(me.name)} VS {m.opponent ? shortName(m.opponent.name) : '—'}
        </span>
        <span className="truncate text-[12px] text-neutral-500">
          {dayMonth(m.date)}, {m.tournamentName}
        </span>
      </span>
      <span className={'shrink-0 text-[15px] font-bold tabular-nums ' + (m.won ? '' : 'text-neutral-500')} data-testid="played-match-score">
        {mine ?? ''} - {theirs ?? ''}
      </span>
    </>
  );
  const cls = 'flex items-center gap-3 px-5 py-3';
  return href ? (
    <Link href={href} className={cls + ' hover:bg-neutral-50'} data-testid="played-match" data-won={m.won ? 'yes' : 'no'}>
      {body}
    </Link>
  ) : (
    <div className={cls} data-testid="played-match" data-won={m.won ? 'yes' : 'no'}>
      {body}
    </div>
  );
}

export function PlayedTournaments({ me, tournamentHref }: { me: Person; tournamentHref: (id: string) => string }) {
  const { t } = useTranslation();
  const loaded = useAnalytics(me.id, null);
  const a = loaded.data;
  const [picked, setPicked] = useState<number | null>(null);

  if (!a)
    return loaded.error ? <p className="m-0 p-6 text-[13px] text-neutral-500">{loaded.error}</p> : <Spinner className="m-auto" />;

  const all = [...a.tournaments].sort((x, y) => y.date.localeCompare(x.date));
  if (all.length === 0)
    return (
      <p className="m-0 py-16 text-center text-[14px] text-neutral-500" data-testid="played-empty">
        {t('no_tournaments')}
      </p>
    );

  // Сезоны — новые первыми; по умолчанию — последний сыгранный.
  const seasons = a.seasons.length ? a.seasons : [...new Set(all.map((t) => Number(t.date.slice(0, 4))))];
  const season = picked !== null && seasons.includes(picked) ? picked : seasons[0];
  const at = seasons.indexOf(season);
  const matches = a.matches.filter((m) => m.date.startsWith(String(season)));
  const arrow = 'grid size-9 place-items-center rounded-full text-neutral-500 enabled:hover:bg-neutral-100 disabled:opacity-30';

  return (
    <div className="relative h-full min-h-0 overflow-y-auto bg-shell-page pb-28 md:pb-6" data-testid="played">
      {/* Синяя шапка со знаком ✳ (14.12.2026): уходит под ленту последних турниров. */}
      <BrandBand className="h-[170px]" />
      <h2 className="relative m-0 px-5 text-[18px] font-bold max-md:text-white md:pt-5">{t('latest_tournaments')}</h2>
      <div className="relative flex snap-x scroll-px-5 gap-3 overflow-x-auto px-5 pt-3 pb-3 [scrollbar-width:none]" data-testid="played-strip">
        {all.slice(0, 6).map((t) => (
          <RecentCard key={t.id} t={t} href={tournamentHref(t.id)} />
        ))}
      </div>

      <h2 className="relative m-0 px-5 pt-5 text-[18px] font-bold">{t('latest_matches')}</h2>
      <div className="flex items-center gap-2 px-3 pt-2 pb-1" data-testid="played-season">
        <button type="button" aria-label="Предыдущий сезон" className={arrow} disabled={at >= seasons.length - 1} onClick={() => setPicked(seasons[at + 1])} data-testid="played-season-prev">
          <ChevronLeft size={18} />
        </button>
        <span aria-hidden className="h-px flex-1 bg-neutral-200" />
        <span className="flex items-center gap-1.5 text-[17px] font-bold tabular-nums" data-testid="played-season-value">
          <CalendarDays size={18} className="text-neutral-500" />
          {season}
        </span>
        <span aria-hidden className="h-px flex-1 bg-neutral-200" />
        <button type="button" aria-label="Следующий сезон" className={arrow} disabled={at <= 0} onClick={() => setPicked(seasons[at - 1])} data-testid="played-season-next">
          <ChevronRight size={18} />
        </button>
      </div>

      <div className="flex flex-col">
        {matches.map((m) => (
          <MatchRow key={m.id} m={m} me={me} href={m.tournamentId ? tournamentHref(m.tournamentId) : null} />
        ))}
      </div>
    </div>
  );
}
