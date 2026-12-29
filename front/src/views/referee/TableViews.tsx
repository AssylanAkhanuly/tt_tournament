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
import { CheckCircle2, ChevronLeft, Play } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';

import {
  gameCap,
  fetchScoring,
  scoreMatch,
  validGame,
  type ScoringAction,
  type ScoringMatch,
} from '@/entities/tournament';
import { useLoad } from '@/shared/lib/useLoad';

import { NO_MARKS, ScoreStage, StageTab, serverOf, type Mark, type Marks, type Pair } from './ScoreStage';
import { RefereeShell } from './RefereeShell';
import { useTournamentTabs } from './useTournamentTabs';

const NUM = 'font-[family-name:var(--font-jersey)] font-extrabold tracking-tighter tabular-nums leading-none';

function when(iso: string | null): string {
  if (!iso) return '';
  return new Date(iso).toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
}


/** Строка под заголовком матча на табло: стол, группа, круг. */
function caption(m: ScoringMatch): string {
  return [m.table ? `Стол ${m.table}` : '', `Группа ${m.group}`, m.round ? `круг ${m.round}` : ''].filter(Boolean).join(' · ');
}



// ── Э9.3 Ввод счёта · Э9.5 Результат отправлен ────────────────────────────────

/** Очки идущей партии живут на телефоне судьи до записи партии и переживают
    перезагрузку страницы (хранилище закрыто — просто с нуля). */
function useDraft(matchId: number | string): [Pair, (p: Pair) => void] {
  const key = `scoring-draft:${matchId}`;
  const [draft, setDraft] = useState<Pair>(() => {
    try {
      const v: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');
      return Array.isArray(v) && v.length === 2 ? [Number(v[0]) || 0, Number(v[1]) || 0] : [0, 0];
    } catch {
      return [0, 0];
    }
  });
  const save = (p: Pair) => {
    setDraft(p);
    try {
      localStorage.setItem(key, JSON.stringify(p));
    } catch {
      /* закрытое хранилище — очки только в памяти */
    }
  };
  return [draft, save];
}

/** Кто подаёт первым в матче (0 | 1) — на телефоне судьи, как и очки. По
    нему считается подающий в любой момент (`serverOf`). */
function useFirstServer(matchId: number | string): [0 | 1, (v: 0 | 1) => void] {
  const key = `scoring-serve:${matchId}`;
  const [first, setFirst] = useState<0 | 1>(() => {
    try {
      return localStorage.getItem(key) === '1' ? 1 : 0;
    } catch {
      return 0;
    }
  });
  const save = (v: 0 | 1) => {
    setFirst(v);
    try {
      localStorage.setItem(key, String(v));
    } catch {
      /* закрытое хранилище — только в памяти */
    }
  };
  return [first, save];
}

/** Тайм-аут и карточки матча — на телефоне судьи, как очки и подача. До 27.12.2026 здесь лежала пара «жёлтая есть / нет» —
 *  такая запись идущего матча читается как жёлтые. */
function useMarks(matchId: number | string): [[Marks, Marks], (k: 0 | 1, mark: Mark) => void] {
  const key = `scoring-cards:${matchId}`;
  const [marks, setMarks] = useState<[Marks, Marks]>(() => {
    try {
      const v: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');
      const one = (x: unknown): Marks => (typeof x === 'boolean' ? { ...NO_MARKS, yellow: x } : { ...NO_MARKS, ...(x as Partial<Marks> | null) });
      return Array.isArray(v) && v.length === 2 ? [one(v[0]), one(v[1])] : [NO_MARKS, NO_MARKS];
    } catch {
      return [NO_MARKS, NO_MARKS];
    }
  });
  const toggle = (k: 0 | 1, mark: Mark) => {
    const next: [Marks, Marks] = [...marks];
    next[k] = { ...next[k], [mark]: !next[k][mark] };
    setMarks(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      /* закрытое хранилище — только в памяти */
    }
  };
  return [marks, toggle];
}

const same = (x?: Pair, y?: Pair) => !!x && !!y && x[0] === y[0] && x[1] === y[1];
/** Что нужно табло от матча: турнирный матч или личная встреча Лиги ✳ 30.12.2026. */
export type BoardMatch = Pick<ScoringMatch, 'gamesToWin' | 'games' | 'score1' | 'score2' | 'player1' | 'player2'> & { id: number | string };

const decidedOf = (m: BoardMatch) => (m.score1 ?? 0) === m.gamesToWin || (m.score2 ?? 0) === m.gamesToWin;
/** Какую партию показать после ответа сервера: идущую, у решённого — последнюю. */
const focusOf = (m: BoardMatch) => (decidedOf(m) ? Math.max(0, m.games.length - 1) : m.games.length);

export function Center({ label, score, testId, note }: { label?: string; score: string; testId: string; note?: string }) {
  return (
    <>
      {label && <div className="justify-self-end text-[11px] font-semibold tracking-[0.18em] text-[var(--acc)] uppercase" data-testid="score-game-label">{label}</div>}
      <div className={NUM + ' col-start-2 text-[30px] md:text-[56px]'} data-testid={testId}>{score}</div>
      {note && <div className="justify-self-start text-[12px] text-current/55" data-testid="score-rule">{note}</div>}
    </>
  );
}

const LINK = 'text-[13px] font-medium text-current/70 underline-offset-4 hover:text-current hover:underline';

/** `doneLabel` — действие у решённого матча; `totalMode` — можно ли внести итог без партий. */
export function ScoreBoard({ m, title, caption, act, doneLabel = 'Подтвердить', totalMode = true }: {
  m: BoardMatch;
  title: string;
  caption: string;
  act: (body: ScoringAction) => Promise<BoardMatch | null>;
  doneLabel?: string;
  totalMode?: boolean;
}) {
  const n = m.gamesToWin;
  const s1 = m.score1 ?? 0;
  const s2 = m.score2 ?? 0;
  const decided = decidedOf(m);
  const live = decided ? null : m.games.length;
  const [draft, setDraft] = useDraft(m.id);
  const [edits, setEdits] = useState<Record<number, Pair>>({});
  const [sel, setSel] = useState(() => focusOf(m));
  const [total, setTotal] = useState<Pair | null>(null);
  const [firstServer, setFirstServer] = useFirstServer(m.id);
  const [marks, toggleMark] = useMarks(m.id);

  const isLive = total === null && sel === live;
  const recorded = m.games[sel] as Pair | undefined;
  const edited = !isLive && recorded && edits[sel] && !same(edits[sel], recorded) ? edits[sel] : undefined;
  const shown: Pair = total ?? (isLive ? draft : (edited ?? recorded ?? [0, 0]));

  // Очки стороны — шагом «+» / «−» или числом, вписанным в табло ✳ (01.12.2026). По правилам настольного тенниса:
  // до 11, при 10 : 10 — до разрыва в два; лишнего (13 : 0) не впишешь — число упирается в предел (`gameCap`).
  // Партия сыграна по правилам — записывается сама; `more` — следом вписывают второе число, ждём его.
  const put = (side: 0 | 1, v: number, more = false) => {
    const next = [...shown] as Pair;
    next[side] = Math.max(0, v);
    if (total) {
      next[side] = Math.min(n, next[side]);
      return setTotal(next);
    }
    const o = side === 0 ? 1 : 0;
    next[side] = Math.min(next[side], gameCap(next[o]));
    next[o] = Math.min(next[o], gameCap(next[side]));
    if (!isLive) return setEdits({ ...edits, [sel]: next });
    setDraft(next);
    if (!more && validGame(next[0], next[1]))
      void act({ action: 'game', a: next[0], b: next[1] }).then((f) =>
        after(f, () => {
          setDraft([0, 0]);
          toast.success(`Партия ${(live ?? 0) + 1} записана: ${next[0]} : ${next[1]}`);
        }),
      );
  };
  const step = (side: 0 | 1, d: 1 | -1) => {
    navigator.vibrate?.(8);
    put(side, shown[side] + d);
  };
  const after = (fresh: BoardMatch | null, then?: () => void) => {
    if (!fresh) return;
    then?.();
    setSel(focusOf(fresh));
  };
  const dropEdit = () => {
    const rest = { ...edits };
    delete rest[sel];
    setEdits(rest);
  };

  let tab: ReactNode;
  let below: ReactNode = null;
  if (total) {
    const ok = Math.max(...total) === n && Math.min(...total) < n;
    tab = (
      <StageTab onPress={() => void act({ action: 'submit', score1: total[0], score2: total[1] })} disabled={!ok} tone="success" testId="score-submit-total">
        <CheckCircle2 size={18} /> Подтвердить
      </StageTab>
    );
    below = <button type="button" className={LINK} onClick={() => setTotal(null)}>Считать по партиям</button>;
  } else if (isLive) {
    tab = (
      <StageTab
        onPress={() => void act({ action: 'game', a: draft[0], b: draft[1] }).then((f) => after(f, () => setDraft([0, 0])))}
        disabled={!validGame(draft[0], draft[1])}
        testId="score-record"
      >
        Записать партию
      </StageTab>
    );
    if (totalMode && m.games.length === 0 && draft[0] + draft[1] === 0)
      below = <button type="button" className={LINK} onClick={() => setTotal([0, 0])} data-testid="score-total-mode">Записать только итог</button>;
  } else if (edited) {
    tab = (
      <StageTab
        onPress={() => void act({ action: 'set_game', index: sel, a: edited[0], b: edited[1] }).then((f) => after(f, dropEdit))}
        disabled={!validGame(edited[0], edited[1])}
        testId="score-save-game"
      >
        Сохранить партию {sel + 1}
      </StageTab>
    );
    below = <button type="button" className={LINK} onClick={dropEdit} data-testid="score-cancel-edit">Отменить правку</button>;
  } else {
    tab = decided ? (
      <StageTab onPress={() => void act({ action: 'submit' })} tone="success" testId="score-submit">
        <CheckCircle2 size={18} /> {doneLabel}
      </StageTab>
    ) : (
      <StageTab onPress={() => setSel(live ?? 0)} tone="quiet" testId="score-to-live">
        К партии {(live ?? 0) + 1}
      </StageTab>
    );
    // «Снять партию» снята ✳ (01.12.2026, решение владельца продукта): сыгранную партию правят, выбрав её в таблице.
  }

  return (
    <ScoreStage
      player1={m.player1}
      player2={m.player2}
      points={shown}
      onStep={step}
      onSet={put}
      center={
        total ? (
          <Center label="Итог матча" score={`${total[0]} : ${total[1]}`} testId="score-total" />
        ) : (
          <Center score={`${s1} : ${s2}`} testId="score-total" />
        )
      }
      title={title}
      caption={caption}
      games={m.games}
      rows={Math.max(2 * n - 1, m.games.length)}
      live={total ? null : live}
      draft={draft}
      selected={total ? -1 : sel}
      onSelect={total ? undefined : setSel}
      tab={tab}
      below={below}
      cards={{ of: marks, toggle: toggleMark }}
      serve={
        isLive && live !== null
          ? {
              side: serverOf(firstServer, live, draft),
              // Отдать подачу другому — значит поменять, кто подавал первым в матче.
              set: (k) => {
                if (k !== serverOf(firstServer, live, draft)) setFirstServer(firstServer === 0 ? 1 : 0);
              },
            }
          : undefined
      }
    />
  );
}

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
          {m.status === 'finished' ? (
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
