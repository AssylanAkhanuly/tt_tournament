'use client';

/* «Мой стол» ✳ (27.12.2026, просьба владельца продукта: «зашёл в турнир — вижу работу своей роли, обе роли — вместе») —
   вкладка страницы турнира у судьи стола: матч, с которым работать сейчас, крупно и остальные его матчи строками.
   Та же карточка матча стоит на главной судьи (`RefereeHome`). */

import { Spinner, toast } from '@heroui/react';
import { ChevronRight, Play } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { shortName } from '@/shared/lib/name';
import { PeopleStack } from '@/shared/ui/PeopleStack';
import { fetchMyTable, scoreMatch, tournamentPhoto, type ScoringMatch } from '@/entities/tournament';
import { useLoad } from '@/shared/lib/useLoad';
import { Person, SectionHead } from '@/shared/ui/HomeKit';

/** Матч стола, с которым работать сейчас: идущий, иначе — ближайший. */
export const currentMatch = (ms: ScoringMatch[]) => ms.find((m) => m.status === 'in_progress') ?? ms.find((m) => m.status === 'pending');

/** Матч стола карточкой. `inside` — на странице самого турнира: без снимка и названия, их уже видно. */
export function TableMatch({ m, inside = false }: { m: ScoringMatch; inside?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const href = `/referee/table/${m.tournament.id}/${m.id}`;
  // Несыгранный — «Старт матча» сразу начинает его и открывает табло; идущий — просто табло.
  const go = () => {
    // Командную встречу начинают расстановки — на самом табло ✳ 30.12.2026.
    if (m.status !== 'pending' || m.discipline === 'team') return router.push(href);
    setBusy(true);
    scoreMatch(m.tournament.id, m.id, { action: 'start' }).then(
      () => router.push(href),
      (e: Error) => {
        setBusy(false);
        toast.danger(e.message);
      },
    );
  };
  const when = m.scheduledAt ? new Date(m.scheduledAt).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'Время уточняется';
  const live = m.status === 'in_progress';
  return (
    <section className="flex flex-col gap-3" data-testid="home-table">
      <SectionHead title={live ? 'Идёт за моим столом' : 'Мой стол'} />
      <div className="overflow-hidden rounded-[22px] bg-white shadow-[0_1px_2px_rgb(16_24_40_/_.06),0_8px_20px_-12px_rgb(16_24_40_/_.2)]">
        {inside ? (
          <span className="flex items-center justify-between gap-3 border-b border-neutral-100 px-4 py-3 text-[14px] font-semibold">
            <span className="rounded-full bg-brand-600 px-2.5 py-1 text-[12px] text-white">Стол {m.table ?? '—'}</span>
            <span className="text-neutral-700">{when}</span>
          </span>
        ) : (
          <span className="relative block h-28">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={tournamentPhoto(m.tournament.id)} alt="" className="size-full object-cover" />
            <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-sky-950/70 to-transparent" />
            <span className="absolute top-2.5 left-2.5 rounded-full bg-brand-600 px-2.5 py-1 text-[12px] font-semibold text-white">Стол {m.table ?? '—'}</span>
            <span className="absolute top-2.5 right-2.5 rounded-full bg-white/90 px-2.5 py-1 text-[12px] font-semibold text-neutral-900 backdrop-blur">{when}</span>
            <span className="absolute inset-x-3 bottom-2.5 truncate text-[14px] font-semibold text-white">{m.tournament.name}</span>
          </span>
        )}
        <span className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 px-4 pt-3.5">
          <Side p={m.player1} />
          <span className="flex flex-col items-center">
            <span className="text-[15px] font-bold text-neutral-400 tabular-nums">{live ? `${m.score1 ?? 0} : ${m.score2 ?? 0}` : 'VS'}</span>
            <span className="text-[11px] text-neutral-500">
              группа {m.group}
              {m.round ? ` · круг ${m.round}` : ''}
            </span>
          </span>
          <Side p={m.player2} />
        </span>
        <span className="block p-4">
          <button
            type="button"
            disabled={busy}
            onClick={go}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-brand-600 text-[15px] font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
            data-testid="home-table-start"
          >
            <Play size={17} /> {live ? 'Продолжить счёт' : 'Старт матча'}
          </button>
        </span>
      </div>
    </section>
  );
}

/** Пара и команда ✳ (30.12.2026) — стопкой игроков и именем стороны. */
function Side({ p }: { p: ScoringMatch['player1'] }) {
  if (!p.members?.length) return <Person name={p.name} avatar={p.avatar} sub={p.region} />;
  return (
    <span className="flex min-w-0 flex-col items-center gap-2 text-center">
      <PeopleStack people={p.members} max={3} size="lg" />
      <span className="text-[13px] leading-tight font-semibold text-neutral-900">{shortName(p.name)}</span>
    </span>
  );
}

const time = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'Время уточняется';

function MatchRow({ m }: { m: ScoringMatch }) {
  const done = m.status === 'finished';
  return (
    <li className="border-t border-neutral-100 first:border-t-0">
      <Link href={`/referee/table/${m.tournament.id}/${m.id}`} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-neutral-50" data-testid="my-table-row" data-status={m.status}>
        <span className="w-28 shrink-0 text-[13px] text-neutral-500 max-sm:w-20">
          {time(m.scheduledAt)}
          <span className="block">Стол {m.table ?? '—'}</span>
        </span>
        <span className="min-w-0 flex-1 text-[14px] font-medium text-neutral-900">
          <span className="block truncate">{m.player1.name}</span>
          <span className="block truncate">{m.player2.name}</span>
        </span>
        {done && <span className="shrink-0 text-[15px] font-semibold tabular-nums">{m.score1 ?? 0} : {m.score2 ?? 0}</span>}
        <ChevronRight aria-hidden size={16} className="shrink-0 text-neutral-400" />
      </Link>
    </li>
  );
}

export function MyTable({ tournamentId }: { tournamentId: string }) {
  const table = useLoad(fetchMyTable, `my-table:${tournamentId}`);
  if (table.error) return <p className="p-6 text-[13px] text-red-600">{table.error}</p>;
  if (!table.data) return <Spinner className="m-auto self-center" />;
  const mine = table.data.filter((m) => m.tournament.id === tournamentId);
  const now = currentMatch(mine);
  const next = mine.filter((m) => m !== now && m.status !== 'finished');
  const done = mine.filter((m) => m.status === 'finished');
  return (
    <div className="h-full overflow-y-auto" data-testid="my-table">
      <div className="mx-auto flex max-w-[760px] flex-col gap-6 px-5 py-5 max-md:px-4">
        {!mine.length && <p className="py-16 text-center text-[14px] text-neutral-500" data-testid="my-table-empty">Матчей за столом нет</p>}
        {now && <TableMatch m={now} inside />}
        {([['Дальше', next], ['Сыграны', done]] as const).map(([title, rows]) => rows.length > 0 && (
          <section key={title} className="flex flex-col gap-3">
            <SectionHead title={title} />
            <ul className="m-0 list-none overflow-hidden rounded-[22px] bg-white p-0 shadow-[0_1px_2px_rgb(16_24_40_/_.06),0_8px_20px_-12px_rgb(16_24_40_/_.2)]">
              {rows.map((m) => <MatchRow key={m.id} m={m} />)}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
