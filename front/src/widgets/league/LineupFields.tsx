'use client';

/* Расстановка сторон командной встречи: A, B, C против X, Y, Z ✳ (30.12.2026 — отдельно от окна счёта: её же судья стола вносит
   перед началом встречи). Состав — отмеченные на тур игроки, приходит с сервера. */

import { Picker } from '@/shared/ui/Picker';

export const SIDE_A = ['A', 'B', 'C', 'D', 'E'];
export const SIDE_B = ['X', 'Y', 'Z', 'U', 'V'];

type Named = { id: string; name: string };
/** Встреча Лиги или командного турнира ✳ 30.12.2026. */
export type LineupMatch = { teamA: { name: string }; teamB: { name: string }; squadA: Named[]; squadB: Named[] };

export function LineupFields({ match, lineupA, lineupB, onA, onB, canEdit }: { match: LineupMatch; lineupA: string[]; lineupB: string[]; onA: (v: string[]) => void; onB: (v: string[]) => void; canEdit: boolean }) {
  return (
    <div className="grid grid-cols-2 gap-4">
      {[
        { team: match.teamA, squad: match.squadA, lineup: lineupA, set: onA, letters: SIDE_A, side: 'a' },
        { team: match.teamB, squad: match.squadB, lineup: lineupB, set: onB, letters: SIDE_B, side: 'b' },
      ].map(({ team, squad, lineup, set, letters, side }) => (
        <section key={side} className="flex min-w-0 flex-col gap-2" data-testid={'lineup-' + side}>
          <h3 className="m-0 text-[13px] font-semibold">{team.name}</h3>
          {lineup.map((id, i) => (
            <div key={i} className="flex items-center gap-2">
              <span className="w-5 text-[13px] font-semibold text-neutral-500">{letters[i]}</span>
              <Picker
                label={team.name + ' — ' + letters[i]}
                value={id || null}
                placeholder="Игрок"
                isDisabled={!canEdit}
                options={squad.map((p) => ({ id: p.id, label: p.name, isDisabled: lineup.includes(p.id) && p.id !== id }))}
                onChange={(v) => set(lineup.map((x, j) => (j === i ? v : x)))}
                testId={'lineup-' + side + '-' + i}
              />
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}
