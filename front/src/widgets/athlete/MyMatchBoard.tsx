'use client';

/* «Мой матч» ✳ (30.11.2026, flows/14 Э14.5): идёт, следующий и последний сыгранный матч спортсмена —
   карточками на серой странице, как профиль. Матч нарисован **табло**: две строки — я сверху, соперник
   снизу, — партии столбцами и счёт матча крупно справа. Я всегда сверху, даже если в паре я второй:
   счёт и партии разворачиваются под меня. Под табло — соперник: рейтинг и личные встречи.

   Счёт ведёт судья стола, а у пары «без судьи» — главный судья; спортсмен счёт не вносит ✳ (09.12.2026, решение
   владельца продукта). Вызов на стол — полосой «Вас вызвали на стол N» на карточке матча. Данные — `useMyMatches`
   (опрос раз в 15 с): записанная судьёй партия появляется сама. Очков идущей партии здесь нет — они живут
   на телефоне судьи до записи партии. */

import { Chip, Spinner } from '@heroui/react';
import { Megaphone } from 'lucide-react';
import type { ReactNode } from 'react';

import { useMyMatches, type MyMatch, type ScoringPlayer } from '@/entities/tournament';
import { shortName } from '@/shared/lib/name';
import { PersonAvatar } from '@/shared/ui/PersonAvatar';

const CARD = 'flex min-w-0 flex-col rounded-2xl border border-neutral-200/80 bg-shell-page';
const num2 = (v: number) => v.toFixed(2).replace('.', ',');

function when(iso: string | null) {
  if (!iso) return null;
  const d = new Date(iso);
  return d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' }) + ', ' + d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
}

/** Матч со стороны спортсмена: я, соперник, партии и счёт в моём порядке. */
function mySide(m: MyMatch, userId: string) {
  const first = m.player1?.id === userId;
  const me = first ? m.player1 : m.player2;
  const them = first ? m.player2 : m.player1;
  const games = m.games.map(([a, b]) => (first ? [a, b] : [b, a]) as [number, number]);
  const score = m.score1 === null || m.score2 === null ? null : first ? [m.score1, m.score2] : [m.score2, m.score1];
  return { me, them, games, score, won: m.winnerId ? m.winnerId === me?.id : null };
}

const KIND = {
  current: { label: 'Идёт', color: 'success' as const },
  next: { label: 'Следующий матч', color: 'accent' as const },
  last: { label: 'Последний результат', color: 'default' as const },
};

function Row({ who, games, mine, total, lead }: { who: ScoringPlayer | null; games: [number, number][]; mine: boolean; total: number | null; lead: boolean }) {
  return (
    <div className="flex items-center gap-3 py-2" data-testid={mine ? 'my-match-me' : 'my-match-them'}>
      {who ? <PersonAvatar name={who.name} src={who.avatar} id={who.id} sex={who.sex} size="md" /> : <span className="size-10 shrink-0 rounded-full bg-neutral-100" />}
      <span className={'min-w-0 flex-1 truncate text-[15px] ' + (mine ? 'font-semibold' : 'font-medium')} title={who?.name}>
        {who ? shortName(who.name) : '—'}
      </span>
      <span className="flex gap-1">
        {games.map(([a, b], i) => (
          <span
            key={i}
            className={'grid h-9 w-8 place-items-center rounded-md text-[14px] tabular-nums ' + (a > b ? 'bg-brand-50 font-semibold text-brand-700' : 'bg-neutral-50 text-neutral-500')}
            data-testid="my-match-game"
          >
            {a}
          </span>
        ))}
      </span>
      <span
        className={'grid h-9 w-11 place-items-center rounded-md text-[20px] font-bold tabular-nums ' + (lead ? 'bg-brand-600 text-white' : 'bg-neutral-100 text-neutral-700')}
        data-testid={mine ? 'my-match-score-me' : 'my-match-score-them'}
      >
        {total ?? '–'}
      </span>
    </div>
  );
}

function MatchCard({ kind, m, userId }: { kind: keyof typeof KIND; m: MyMatch; userId: string }) {
  const s = mySide(m, userId);
  const meLead = !!s.score && s.score[0] > s.score[1];
  const themLead = !!s.score && s.score[1] > s.score[0];
  const place = [m.group, m.round ? `круг ${m.round}` : ''].filter(Boolean).join(' · ');
  const facts: ReactNode[] = [];
  if (m.table) facts.push(<span key="t" data-testid="my-match-table">Стол {m.table}</span>);
  const at = when(m.scheduledAt);
  if (at) facts.push(<span key="w" data-testid="my-match-time">{at}</span>);
  return (
    <section
      className={CARD + ' gap-3 p-5 ' + (kind === 'current' ? 'ring-2 ring-brand-500 lg:col-span-2' : '')}
      data-testid="my-match"
      data-kind={kind}
      data-match={m.id}
    >
      <header className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Chip size="sm" variant="soft" color={KIND[kind].color}>
          {kind === 'current' && <span aria-hidden className="mr-1 inline-block size-1.5 animate-pulse rounded-full bg-current" />}
          {KIND[kind].label}
        </Chip>
        {kind === 'last' && s.won !== null && (
          <Chip size="sm" variant="soft" color={s.won ? 'success' : 'danger'} data-testid="my-match-result">
            {s.won ? 'Победа' : 'Поражение'}
          </Chip>
        )}
        <span className="ml-auto flex gap-3 text-[13px] font-medium text-neutral-600">{facts}</span>
      </header>
      {/* Вызов на стол ✳ (09.12.2026, flows/06 Э6.6): полоса до начала матча. */}
      {m.calledAt && m.status !== 'finished' && (
        <div className="flex items-center gap-3 rounded-xl bg-amber-50 px-4 py-3 text-amber-900" data-testid="my-match-called">
          <Megaphone size={18} className="shrink-0" />
          <span className="text-[15px] font-semibold">Вас вызвали на стол {m.table}</span>
        </div>
      )}
      <div className="min-w-0">
        <p className="m-0 truncate text-[16px] font-semibold" data-testid="my-match-tournament">{m.tournament.name}</p>
        {place && <p className="m-0 mt-0.5 text-[13px] text-neutral-500">{place}</p>}
      </div>
      <div className="divide-y divide-neutral-100 border-y border-neutral-100" data-testid="my-match-board">
        <Row who={s.me} games={s.games} mine total={s.score?.[0] ?? null} lead={meLead} />
        <Row who={s.them} games={s.games.map(([a, b]) => [b, a])} mine={false} total={s.score?.[1] ?? null} lead={themLead} />
      </div>
      {m.opponent && (
        <dl className="m-0 flex flex-wrap gap-x-6 gap-y-1 text-[13px]" data-testid="my-match-opponent">
          <div className="flex gap-1.5">
            <dt className="text-neutral-500">Рейтинг соперника</dt>
            <dd className="m-0 font-semibold tabular-nums" data-testid="my-match-opponent-rating">{m.opponent.rating === null ? '—' : num2(m.opponent.rating)}</dd>
          </div>
          <div className="flex gap-1.5">
            <dt className="text-neutral-500">Личные встречи</dt>
            <dd className="m-0 font-semibold tabular-nums" data-testid="my-match-h2h">
              {m.opponent.wins} : {m.opponent.losses}
            </dd>
          </div>
        </dl>
      )}
    </section>
  );
}

export function MyMatchBoard({ userId }: { userId: string }) {
  const loaded = useMyMatches();
  const d = loaded.data;
  return (
    <div className="h-full min-h-0 overflow-y-auto bg-neutral-100 md:bg-transparent" data-testid="my-matches">
      <div className="grid gap-4 p-4 lg:grid-cols-2">
        {!d ? (
          loaded.error ? (
            <p className="m-0 text-[13px] text-red-600 lg:col-span-2" data-testid="my-match-error">{loaded.error}</p>
          ) : (
            <Spinner className="m-auto lg:col-span-2" />
          )
        ) : !d.current && !d.next && !d.last ? (
          <p className="m-0 py-10 text-center text-[14px] text-neutral-500 lg:col-span-2" data-testid="my-match-empty">
            Матчей нет
          </p>
        ) : (
          <>
            {d.current && <MatchCard kind="current" m={d.current} userId={userId} />}
            {d.next && <MatchCard kind="next" m={d.next} userId={userId} />}
            {d.last && <MatchCard kind="last" m={d.last} userId={userId} />}
          </>
        )}
      </div>
    </div>
  );
}
