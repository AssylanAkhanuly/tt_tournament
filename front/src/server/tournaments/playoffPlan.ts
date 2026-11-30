/* Плей-офф по итогам групп: чистая часть ✳ (30.11.2026, ENGINE.md «Плей-офф по итогам групп»; тесты —
   `playoffPlan.test.ts`, по TDD). Без базы: кто может сыграть в матче сетки, как назвать круг и как разложить
   матчи по слотам, столам и судьям стола.

   Правила раскладки — те же, что у групп (`schedule.assignSlots`): в слоте не больше min(столов, судей)
   матчей, у каждого свой стол и свой судья — наименее загруженный и не играющий в этом слоте. Два отличия.
   Пары следующих кругов ещё не известны, поэтому «играет в слоте» — любой игрок поддерева матча: тот, кто ещё
   может до него дойти. И круг не начинается, пока не разложен предыдущий: финал не играется одновременно с
   полуфиналом. Нагрузка считается вместе с групповым этапом (`load`), чтобы ровной она была за весь турнир. */

/** Матч сетки для раскладки: круг (с нуля), место в круге (с нуля) и все, кто может в нём сыграть. */
export type PlayoffJob<K, P> = { key: K; round: number; slot: number; players: P[] };

/** Матчи сетки по кругам — без проходов первого круга (пропуск — не матч). `positions` — позиции сетки сверху
    вниз, длина — степень двойки; `null` — пропуск круга. */
export function playoffJobs<P>(positions: (P | null)[]): Omit<PlayoffJob<null, P>, 'key'>[] {
  const out: Omit<PlayoffJob<null, P>, 'key'>[] = [];
  const rounds = Math.round(Math.log2(positions.length));
  for (let r = 0; r < rounds; r++) {
    const width = 2 ** (r + 1);
    for (let s = 0; s < positions.length / width; s++) {
      const players = positions.slice(s * width, (s + 1) * width).filter((p): p is P => p !== null);
      // В первом круге матч с пропуском не играется: сторона проходит дальше сама.
      if (r === 0 && players.length < 2) continue;
      out.push({ round: r, slot: s, players });
    }
  }
  return out;
}

/** Название круга: «Финал», «1/2 финала», «1/4 финала»… — по числу матчей в круге. */
export function roundLabel(round: number, rounds: number): string {
  const inRound = 2 ** (rounds - 1 - round);
  return inRound === 1 ? 'Финал' : `1/${inRound} финала`;
}

/** Слоты, столы и судьи матчам плей-офф. Возвращает `[ключ, слот, стол, судья]`; слот — с нуля от начала
    плей-офф. Судить некому (все судьи могут играть в этом матче) — судья `null`, матч всё равно в слоте. */
export function assignPlayoff<K, P, R extends P>(
  jobs: PlayoffJob<K, P>[], tables: number, refs: R[], loadIn?: Map<R, number>,
): [K, number, number, R | null][] {
  const capacity = Math.max(1, refs.length ? Math.min(tables, refs.length) : tables);
  const load = new Map<R, number>(refs.map((r) => [r, loadIn?.get(r) ?? 0]));
  const order = new Map<R, number>(refs.map((r, i) => [r, i]));
  const ranked = (busy: Set<P>) => [...refs].sort((a, b) => load.get(a)! - load.get(b)! || order.get(a)! - order.get(b)!).filter((r) => !busy.has(r));
  const out: [K, number, number, R | null][] = [];
  let slot = 0;
  const rounds = [...new Set(jobs.map((j) => j.round))].sort((a, b) => a - b);
  for (const round of rounds) {
    let queue = jobs.filter((j) => j.round === round);
    while (queue.length) {
      const picked = queue.slice(0, capacity);
      const busyOf = (ms: PlayoffJob<K, P>[]) => new Set(ms.flatMap((m) => m.players));
      let free = ranked(busyOf(picked));
      // Свободных судей меньше, чем матчей, — слот отдаёт матчи; последний остаётся, даже без судьи.
      while (refs.length && free.length < picked.length && picked.length > 1) {
        picked.pop();
        free = ranked(busyOf(picked));
      }
      picked.forEach((m, i) => {
        const ref = refs.length ? free[i] ?? null : null;
        out.push([m.key, slot, i + 1, ref]);
        if (ref !== null) load.set(ref, load.get(ref)! + 1);
      });
      const taken = new Set(picked);
      queue = queue.filter((m) => !taken.has(m));
      slot += 1;
    }
  }
  return out;
}
