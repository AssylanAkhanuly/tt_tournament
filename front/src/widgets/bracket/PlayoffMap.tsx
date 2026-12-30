'use client';

/* Карта плей-офф турнира «группы + плей-офф» ✳ (30.10.2026, решение владельца
   продукта): сетка по итогам групп, только смотреть. Посев и метки считает
   сервер (`back/tournaments/playoff.py`): позиция — «A1», «B2»; группа сыграна
   целиком — в позиции её игрок (фамилия с инициалами и фото), рядом метка.
   Рисует плакат `BracketPoster` ✳ (23.11.2026; до того — `BracketFlow`, он
   остался у демо-сетки `/bracket`). */

import { useUnderHeader } from '@/shared/ui/useUnderHeader';
import { useMemo, useState, type ReactNode } from 'react';

import type { Bracket, Side } from '@/entities/bracket/model';
import type { PlayoffMap as PlayoffData, PlayoffSide } from '@/entities/tournament';

import { firstPool, ofPool, poolChoices, poolsOf, POOL_FINAL } from '@/entities/bracket/sections';
import { Picker } from '@/shared/ui/Picker';

import { BracketPoster } from './BracketPoster';
import { SectionBracket } from './SectionBracket';

const toSide = (s: PlayoffSide | null): Side | null =>
  s && {
    id: s.player?.id ?? s.label,
    // Полное «Фамилия Имя» ✳ (01.12.2026): сетка как у WTT пишет фамилию заглавными и имя.
    name: s.player ? s.player.name : s.label,
    tag: s.label,
    avatarUrl: s.player?.avatar ?? undefined,
    placeholder: !s.player,
  };

/** Сетка прокручивается вместе со страницей ✳ (31.12.2026): кнопки раздела плавают над ней. На обзоре — на месте. */
function Scroll({ still, pool, children }: { still: boolean; pool?: string; children: ReactNode }) {
  const ref = useUnderHeader<HTMLDivElement>(still);
  return (
    <div ref={ref} className="min-h-0 flex-1 overflow-auto" data-under-footer={still ? undefined : true} data-testid="playoff-map" data-kind="double" data-pool={pool}>
      <div className="flex w-max min-w-full flex-col gap-5 p-6">{children}</div>
    </div>
  );
}

export function PlayoffMap({ playoff, still = false }: { playoff: PlayoffData; still?: boolean }) {
  const bracket = useMemo<Bracket>(
    () => ({
      format: 'single_elimination',
      // Сетка заведена ✳ (30.11.2026) — у матча счёт, победитель и состояние: плакат подсвечивает победителя
      // и идущий матч; до того — только места.
      matches: playoff.matches.map((m) => ({
        id: m.round + '-' + m.slot,
        round: m.round,
        slot: m.slot,
        a: toSide(m.a),
        b: toSide(m.b),
        scoreA: m.score1 ?? null,
        scoreB: m.score2 ?? null,
        winner: m.winner ? (m.winner === m.a?.player?.id ? 'a' : m.winner === m.b?.player?.id ? 'b' : null) : null,
        status: m.status === 'finished' ? 'done' : m.status === 'in_progress' ? 'live' : 'pending',
      })),
    }),
    [playoff],
  );
  // Сетка «до двух поражений» ✳ (04.12.2026) — по разделам с номерами федерации; на обзоре — только верхняя.
  if (playoff.kind === 'double' && playoff.sections?.length && poolsOf(playoff.sections).length) return <PoolsMap matches={playoff.sections} still={still} />;
  if (playoff.kind === 'double' && playoff.sections?.length)
    return (
      <Scroll still={still}>
        <SectionBracket matches={playoff.sections} tone="light" only={still ? ['upper'] : undefined} />
      </Scroll>
    );
  if (!playoff.matches.length)
    return (
      <p className="px-6 py-8 text-[14px] text-neutral-500" data-testid="playoff-empty">
        Сетки нет
      </p>
    );
  return (
    <div className="flex min-h-0 flex-1 flex-col" data-testid="playoff-map">
      {/* На обзоре — восьмёрка целиком (как плакат лендинга), в «Сетке» — вся сетка по ширине. */}
      <BracketPoster bracket={bracket} lastRounds={still ? 3 : undefined} fit={still ? 'contain' : 'width'} />
    </div>
  );
}

/** «Подгруппы и финал» ✳ (30.12.2026): одна подгруппа или финал — выбором; на обзоре — верхняя сетка финала. */
function PoolsMap({ matches, still }: { matches: NonNullable<PlayoffData['sections']>; still: boolean }) {
  const [asked, setAsked] = useState<string | null>(null);
  const at = still ? POOL_FINAL : (asked ?? firstPool(matches));
  return (
    <Scroll still={still} pool={at}>
      {!still && <Picker label="Подгруппа" className="sticky left-0 z-10 w-52 shrink-0" value={at} options={poolChoices(matches)} onChange={setAsked} testId="playoff-pool" />}
      <SectionBracket key={at} matches={ofPool(matches, at)} tone="light" only={still ? ['upper'] : undefined} />
    </Scroll>
  );
}
