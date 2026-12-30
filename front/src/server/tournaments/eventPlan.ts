/* Раскладка матчей рядом с другими разрядами турнира ✳ (30.12.2026, ENGINE.md «Несколько разрядов в одном турнире»; тесты —
   `eventPlan.test.ts`). Без базы. Столы, судьи и игроки у разрядов общие, поэтому матч встаёт в самый ранний слот, где у его
   игроков нет другого матча, стол свободен и судья не занят. Время — миллисекунды: у разрядов разная длина матча, и
   занятость считается по пересечению отрезков, а не по номеру слота. */

export type Taken = { start: number; end: number; table: number | null; referee: string | null; players: string[] };
/** Матч: кто в нём может играть и какой у него круг — матч круга начинается после всех матчей прежних (у групп круг общий). */
export type PlanJob<K> = { key: K; players: string[]; round: number };
export type Placed<K> = { key: K; start: number; table: number; referee: string | null };

/** `null` — матчи не помещаются в `starts`. Судей нет (`referees` пуст) — матч без судьи. */
export function placeAround<K>(jobs: PlanJob<K>[], o: { starts: number[]; length: number; tables: number; referees: string[]; taken: Taken[] }): Placed<K>[] | null {
  const all: Taken[] = [...o.taken];
  const load = new Map(o.referees.map((r) => [r, 0]));
  const out: Placed<K>[] = [];
  let floor = -Infinity;
  for (const round of [...new Set(jobs.map((j) => j.round))].sort((a, b) => a - b)) {
    let last = floor;
    for (const job of jobs.filter((j) => j.round === round)) {
      let found: Placed<K> | null = null;
      for (const start of o.starts) {
        if (start <= floor) continue;
        const now = all.filter((t) => t.start < start + o.length && start < t.end);
        const busy = new Set(now.flatMap((t) => (t.referee ? [...t.players, t.referee] : t.players)));
        if (job.players.some((p) => busy.has(p))) continue;
        const used = new Set(now.map((t) => t.table));
        const table = Array.from({ length: o.tables }, (_, i) => i + 1).find((n) => !used.has(n));
        if (!table) continue;
        const free = o.referees.filter((r) => !busy.has(r) && !job.players.includes(r)).sort((a, b) => load.get(a)! - load.get(b)!);
        if (o.referees.length && !free.length) continue;
        found = { key: job.key, start, table, referee: free[0] ?? null };
        break;
      }
      if (!found) return null;
      if (found.referee) load.set(found.referee, load.get(found.referee)! + 1);
      all.push({ start: found.start, end: found.start + o.length, table: found.table, referee: found.referee, players: job.players });
      out.push(found);
      last = Math.max(last, found.start);
    }
    floor = last;
  }
  return out;
}
