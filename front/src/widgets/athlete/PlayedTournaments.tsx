'use client';

/* Турниры спортсмена ✳ (13.12.2026, просьба владельца продукта: «точно как в образце»; образец — экран «Matches» с
   Pinterest, pin 1018869115670095846). Вкладка нижней панели кабинета спортсмена. Перенос образца на наши данные:

   - «Live Matches» → «Последние турниры»: квадратные карточки лентой вбок, цвета по кругу — синий, светло-серый,
     коралловый; в углу — таблетка (у нас дата) и точка (у нас знак изменения рейтинга: зелёная — вырос, красная —
     упал); два круга-эмблемы (у нас — свой аватар и кубок турнира); две строки «команда — счёт» (у нас — «Победы N» и
     «Поражения N»);
   - «‹ 📅 Today ›» с линиями по сторонам → «‹ 📅 2026 ›» — сезон, календарный год, как в «Аналитике»;
   - строки матчей без разделителей: два наложенных круга, «A VS B» жирным, «2 Mar, Real Madrid won» серым, счёт
     справа → у нас: соперники турнира группой аватаров (четыре круга и «+N», приём AvatarGroup из документации HeroUI —
     в v3 отдельного компонента нет) ✳ (13.12.2026, просьба владельца продукта), название турнира, «20 дек, +2,49», счёт
     «победы - поражения».

   Строка и карточка открывают турнир. Данные — те же, что у «Аналитики» (`useAnalytics`, вся история одним запросом):
   экран их только раскладывает, сезон турнира — год его даты. Места в турнире в данных нет — не показываем. */

import { Avatar, Spinner } from '@heroui/react';
import { CalendarDays, ChevronLeft, ChevronRight, Trophy } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { signed2, useAnalytics, type AnalyticsTournament, type TournamentField } from '@/entities/rating';
import { placeholderFigure } from '@/shared/lib/figure';
import { PersonAvatar } from '@/shared/ui/PersonAvatar';

const MONTHS = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const dayMonth = (iso: string) => Number(iso.slice(8, 10)) + ' ' + (MONTHS[Number(iso.slice(5, 7)) - 1] ?? '');

/** Цвета карточек ленты по кругу — как у образца: насыщенный синий, светло-серый, коралловый. */
const CARD_TONES = [
  { card: 'bg-qtt-blue text-white', pill: 'bg-white text-qtt-blue', sub: 'text-white' },
  { card: 'bg-neutral-100 text-neutral-800', pill: 'bg-neutral-800 text-white', sub: 'text-neutral-500' },
  { card: 'bg-qtt-coral text-white', pill: 'bg-white text-qtt-coral', sub: 'text-white' },
];

type Me = { id: string; name: string; avatar: string | null; sex?: string | null };

/** Два наложенных круга, как эмблемы двух команд у образца: свой аватар и кубок турнира. */
function Crests({ me, big = false }: { me: Me; big?: boolean }) {
  const size = big ? 'size-11' : 'size-9';
  return (
    <span className="flex shrink-0 items-center">
      <span className={'grid place-items-center overflow-hidden rounded-full bg-white ring-2 ring-white ' + size}>
        <PersonAvatar name={me.name} src={me.avatar} id={me.id} sex={me.sex} size={big ? 'md' : 'sm'} />
      </span>
      <span className={'-ml-2.5 grid place-items-center rounded-full bg-[color-mix(in_srgb,var(--color-qtt-peach)_45%,white)] text-qtt-coral ring-2 ring-white ' + size}>
        <Trophy size={big ? 20 : 16} />
      </span>
    </span>
  );
}

/** Соперники турнира группой ✳ (13.12.2026, просьба владельца продукта: «плотнее и +N игроков»): до трёх кругов внахлёст,
 *  последним — «+N», сколько игроков не показано; при двух и больше соперниках «+N» есть всегда. */
const FACES = 3;
function FieldAvatars({ field }: { field: TournamentField }) {
  const shown = field.people.slice(0, field.count > 1 ? Math.min(FACES, field.count - 1) : field.count);
  const rest = field.count - shown.length;
  const ring = 'size-7 shrink-0 ring-2 ring-shell-page';
  return (
    <span className="flex shrink-0 -space-x-3" data-testid="played-field" data-count={field.count}>
      {shown.map((p) => (
        <Avatar key={p.id} size="sm" className={ring + (p.avatar ? '' : ' bg-neutral-300')}>
          {/* Нет снимка — лицо фигуры-заглушки своего пола, как у `PersonAvatar`. */}
          <Avatar.Image src={p.avatar ?? placeholderFigure(p.id, p.sex)} alt={p.name} className={p.avatar ? 'object-cover' : 'origin-top scale-[1.2] object-cover object-top'} />
          <Avatar.Fallback>{p.name.slice(0, 1)}</Avatar.Fallback>
        </Avatar>
      ))}
      {rest > 0 && (
        <Avatar size="sm" className={ring} data-testid="played-field-more">
          <Avatar.Fallback className="bg-brand-100 text-[10px] font-bold text-brand-700">+{rest}</Avatar.Fallback>
        </Avatar>
      )}
    </span>
  );
}

function RecentCard({ t, tone, me, href }: { t: AnalyticsTournament; tone: (typeof CARD_TONES)[number]; me: Me; href: string }) {
  return (
    <Link href={href} className={'flex w-40 shrink-0 snap-start flex-col gap-3 rounded-3xl p-4 shadow-sm ' + tone.card} data-testid="played-recent" data-tournament={t.id}>
      <span className="flex items-center justify-between">
        <span className={'rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ' + tone.pill}>{dayMonth(t.date)}</span>
        <span className={'size-2 rounded-full ' + (t.delta > 0 ? 'bg-green-500' : t.delta < 0 ? 'bg-red-500' : 'bg-neutral-400')} aria-hidden />
      </span>
      <Crests me={me} big />
      <span className="flex flex-col gap-0.5 text-[13px] font-semibold">
        <span className="line-clamp-1">{t.name}</span>
        <span className={'flex justify-between ' + tone.sub}>
          <span>Победы</span>
          <span className="tabular-nums">{t.wins}</span>
        </span>
        <span className={'flex justify-between ' + tone.sub}>
          <span>Поражения</span>
          <span className="tabular-nums">{t.losses}</span>
        </span>
      </span>
    </Link>
  );
}

export function PlayedTournaments({ me, tournamentHref }: { me: Me; tournamentHref: (id: string) => string }) {
  const loaded = useAnalytics(me.id, null);
  const a = loaded.data;
  const [picked, setPicked] = useState<number | null>(null);

  if (!a)
    return loaded.error ? <p className="m-0 p-6 text-[13px] text-neutral-500">{loaded.error}</p> : <Spinner className="m-auto" />;

  const all = [...a.tournaments].sort((x, y) => y.date.localeCompare(x.date));
  if (all.length === 0)
    return (
      <p className="m-0 py-16 text-center text-[14px] text-neutral-500" data-testid="played-empty">
        Турниров нет
      </p>
    );

  // Сезоны — новые первыми; по умолчанию — последний сыгранный.
  const seasons = a.seasons.length ? a.seasons : [...new Set(all.map((t) => Number(t.date.slice(0, 4))))];
  const season = picked !== null && seasons.includes(picked) ? picked : seasons[0];
  const at = seasons.indexOf(season);
  const rows = all.filter((t) => t.date.startsWith(String(season)));
  const arrow = 'grid size-9 place-items-center rounded-full text-neutral-500 enabled:hover:bg-neutral-100 disabled:opacity-30';

  return (
    <div className="h-full min-h-0 overflow-y-auto bg-shell-page pb-28 md:pb-6" data-testid="played">
      <h2 className="m-0 px-5 pt-5 text-[18px] font-bold">Последние турниры</h2>
      <div className="flex snap-x scroll-px-5 gap-3 overflow-x-auto px-5 pt-3 pb-3 [scrollbar-width:none]" data-testid="played-strip">
        {all.slice(0, 6).map((t, i) => (
          <RecentCard key={t.id} t={t} tone={CARD_TONES[i % CARD_TONES.length]} me={me} href={tournamentHref(t.id)} />
        ))}
      </div>

      <div className="flex items-center gap-2 px-3 pt-4 pb-1" data-testid="played-season">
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

      <ul className="m-0 flex list-none flex-col p-0">
        {rows.map((t) => (
          <li key={t.id}>
            <Link href={tournamentHref(t.id)} className="flex items-center gap-3 px-5 py-3 hover:bg-neutral-50" data-testid="played-row" data-tournament={t.id}>
              <FieldAvatars field={t.field} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-[14px] font-bold">{t.name}</span>
                <span className="truncate text-[12px] text-neutral-500">
                  {dayMonth(t.date)}, {signed2(t.delta)}
                </span>
              </span>
              <span className="shrink-0 text-[15px] font-bold tabular-nums">
                {t.wins} - {t.losses}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
