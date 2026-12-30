'use client';

/* Судья стола ✳ (22.11.2026, flows/09 Э9.2–Э9.5; главная схема
   `flow-tournaments`: «Судья вносит счёт, результат сразу публичный»).

   «Мой стол» (`/referee/table`) — одна карточка текущего матча и одна кнопка
   («Старт матча» / «Продолжить счёт»); очереди стола на экране нет (Э9.2).
   «Ввод счёта» (`/referee/table/<турнир>/<матч>`) — табло `ScoreStage` ✳
   (23.11.2026): стол с фигурами игроков, по краям очки идущей партии с «+» /
   «−», в центре номер партии и счёт матча, в углу таблица партий — щелчок
   переключает на сыгранную, её можно поправить и сохранить. Язычок карточки —
   главное действие: «Записать партию» (активна, когда очки по правилам — до 11,
   при 10 : 10 — до разрыва в два), «Сохранить партию N», «Подтвердить
   результат» (только у решённого матча). Очки идущей партии — на телефоне
   (`useDraft`), на сервер уходит партия целиком. Короткий путь — «Записать только итог». После подтверждения — «Результат
   отправлен» (Э9.5) на том же адресе: партии целиком, кто и когда, «К моему
   столу». Правила и права — на сервере (`tournaments/scoring.py`). */

import { Button, Spinner, toast } from '@heroui/react';
import { ChevronLeft, Play } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import {
  fetchScoring,
  scoreMatch,
  type ScoringAction,
  type ScoringMatch,
} from '@/entities/tournament';
import { useLoad } from '@/shared/lib/useLoad';

import { RefereeShell } from './RefereeShell';
import { Center, ScoreBoard } from './ScoreBoard';
import { ScoreStage, StageTab, type Pair } from './ScoreStage';
import { TeamMatchScoring } from './TeamMatchScoring';
import { useTournamentTabs } from './useTournamentTabs';

function when(iso: string | null): string {
  if (!iso) return '';
  return new Date(iso).toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
}


/** Строка под заголовком матча на табло: стол, группа, круг. */
function caption(m: ScoringMatch): string {
  return [m.table ? `Стол ${m.table}` : '', m.group.length > 2 ? m.group : `Группа ${m.group}`, m.round ? `круг ${m.round}` : ''].filter(Boolean).join(' · ');
}

// ── Э9.3 Ввод счёта · Э9.5 Результат отправлен ────────────────────────────────

function ResultSent({ m }: { m: ScoringMatch }) {
  const router = useRouter();
  const { home } = useTournamentTabs(m.tournament.id);
  const [sel, setSel] = useState(Math.max(0, m.games.length - 1));
  const g = m.games[sel] as Pair | undefined;
  return (
    <div className="h-full" data-testid="score-result">
      <ScoreStage
        player1={m.player1}
        player2={m.player2}
        points={g ?? [m.score1 ?? 0, m.score2 ?? 0]}
        center={<Center label="Результат принят" score={`${m.score1 ?? 0} : ${m.score2 ?? 0}`} testId="result-total" />}
        title={m.tournament.name}
        caption={caption(m)}
        games={m.games}
        rows={m.games.length}
        live={null}
        draft={[0, 0]}
        selected={sel}
        onSelect={setSel}
        tab={
          <StageTab onPress={() => router.push(home)} testId="result-back">
            К моему столу
          </StageTab>
        }
        below={
          <span className="text-[13px] text-current/60" data-testid="result-by">
            {m.resultBy} · {when(m.resultAt)}
          </span>
        }
      />
    </div>
  );
}

export function MatchScoringView({ tournamentId, matchId }: { tournamentId: string; matchId: string }) {
  const router = useRouter();
  // Табло — внутри турнира ✳ (27.12.2026): вкладки над ним те же, после матча — к «Моему столу» этого турнира.
  const { tabs, home } = useTournamentTabs(tournamentId);
  const loaded = useLoad(() => fetchScoring(tournamentId, matchId), `scoring:${tournamentId}:${matchId}`);
  const [fresh, setFresh] = useState<ScoringMatch | null>(null);
  const m = fresh ?? loaded.data;

  const act = (body: ScoringAction) =>
    scoreMatch(tournamentId, matchId, body).then(
      (d) => {
        setFresh(d);
        return d;
      },
      (e: Error) => {
        toast.danger(e.message);
        return null;
      },
    );

  // Заголовок матча — в вырезе карточки табло, шапки страницы нет.
  return (
    <RefereeShell active="Календарь" bleed phoneBare sections={tabs} section="Мой стол">
      {loaded.error ? (
        <p className="p-6 text-[13px] text-red-600">{loaded.error}</p>
      ) : !m ? (
        <Spinner className="m-auto self-center" />
      ) : (
        <div className="relative flex h-full min-h-0 flex-col overflow-y-auto">
          {/* Телефон: шапки кабинета нет — возврат к «Моему столу» кнопкой поверх табло ✳ (23.11.2026). */}
          <Button
            isIconOnly
            variant="tertiary"
            aria-label="Мой стол"
            className="absolute top-5 left-5 z-30 size-10 rounded-full bg-white/90 text-brand-900 shadow-md md:hidden"
            onPress={() => router.push(home)}
            data-testid="score-back"
          >
            <ChevronLeft size={20} />
          </Button>
          {m.discipline === 'team' ? (
            <TeamMatchScoring tournamentId={tournamentId} matchId={matchId} home={() => router.push(home)} total={<ResultSent m={m} />} />
          ) : m.status === 'finished' ? (
            <ResultSent m={m} />
          ) : m.canScore && m.status === 'pending' ? (
            <div className="m-auto flex flex-col items-center gap-3">
              {/* Пара вызвана на стол ✳ (09.12.2026, flows/06 Э6.6) — сигнал начинать. */}
              {m.calledAt && (
                <span className="rounded-full bg-amber-50 px-4 py-1.5 text-[14px] font-semibold text-amber-900" data-testid="table-called">
                  Пара вызвана на стол {m.table} · {new Date(m.calledAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}
                </span>
              )}
              <Button size="lg" className="h-14 min-w-64 rounded-xl" onPress={() => void act({ action: 'start' })} data-testid="table-start">
                <Play size={18} /> Старт матча
              </Button>
            </div>
          ) : m.canScore ? (
            <ScoreBoard m={m} title={m.tournament.name} caption={caption(m)} act={act} />
          ) : (
            <p className="m-auto text-[14px] text-neutral-500">Счёт этого матча ведёт назначенный судья</p>
          )}
        </div>
      )}
    </RefereeShell>
  );
}
