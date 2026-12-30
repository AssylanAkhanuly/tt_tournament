'use client';

/* Табло со счётом по партиям ✳ (30.12.2026 — отдельно от экрана матча: им же ведут личные встречи Лиги и командного турнира,
   `TeamBoard`). Что происходит с записанной партией, решает вызывающий (`act`). */

import { toast } from '@heroui/react';
import { CheckCircle2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';

import { gameCap, validGame, type ScoringAction, type ScoringMatch } from '@/entities/tournament';

import { NO_MARKS, ScoreStage, StageTab, serverOf, type Mark, type Marks, type Pair } from './ScoreStage';

const NUM = 'font-[family-name:var(--font-jersey)] font-extrabold tracking-tighter tabular-nums leading-none';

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
