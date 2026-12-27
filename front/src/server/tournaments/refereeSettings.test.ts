import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { tournamentsTournament as tournaments } from '../db/schema';
import { withTestDatabase } from '../testing/db';
import { makeUser } from '../testing/factories';
import { callJson } from '../testing/http';
import { groupMatchesOf, PLAYOFF_TABLES, score, scheduledWorld } from '../testing/playoff';
import { tournament } from '../testing/rating';
import * as roster from './roster';

/* Настройки судей турнира ✳ (07.12.2026, решение владельца продукта; по TDD): «без судей стола» — расписание без судьи
   стола, счёт вносит главный судья или главный секретарь; приём заявок судей стола и остальных должностей — раздельно. */

withTestDatabase([...PLAYOFF_TABLES, 'tournaments_refereeapplication']);

describe('tournament without table referees', () => {
  it('the schedule is built with no table referee; the chief and the secretary enter scores, others cannot', async () => {
    const w = await scheduledWorld({ format: 'groups', groupSize: 4, players: 4, refs: 0, tables: 2, noTableReferees: true });
    const ms = await groupMatchesOf(w.t.id);
    expect(ms).toHaveLength(6);
    expect(ms.every((m) => m.refereeId === null && m.scheduledAt !== null && m.tableNumber !== null)).toBe(true);
    // В слоте игрок не больше раза: два стола — по две встречи в туре.
    const bySlot = new Map<string, string[]>();
    for (const m of ms) bySlot.set(m.scheduledAt!, [...(bySlot.get(m.scheduledAt!) ?? []), m.player1Id!, m.player2Id!]);
    for (const players of bySlot.values()) expect(new Set(players).size).toBe(players.length);

    const outsider = await makeUser({ name: 'Посторонний' });
    expect((await score(w, outsider.id, ms[0].id, { action: 'submit', score1: 3, score2: 1 })).status).toBe(403);
    expect((await score(w, w.chief.id, ms[0].id, { action: 'submit', score1: 3, score2: 1 })).status).toBe(200);
    expect((await score(w, w.secretary.id, ms[1].id, { action: 'submit', score1: 1, score2: 3 })).status).toBe(200);
    const after = await groupMatchesOf(w.t.id);
    expect(after.filter((m) => m.status === 'finished')).toHaveLength(2);
  }, 120_000);

  it('with table referees the chief, the secretary and the federation admin may enter a final result too', async () => {
    const w = await scheduledWorld({ format: 'groups', groupSize: 4, players: 4, refs: 2, tables: 2 });
    const ms = await groupMatchesOf(w.t.id);
    const total = { action: 'submit', score1: 3, score2: 1 };
    const outsider = await makeUser({ name: 'Посторонний' });
    expect((await score(w, outsider.id, ms[0].id, total)).status).toBe(403);
    // Партии по ходу ведёт только судья стола.
    expect((await score(w, w.admin.id, ms[0].id, { action: 'game', a: 11, b: 5 })).status).toBe(403);
    // Судья стола записал партию — итог администратора главнее, расходящиеся партии сняты.
    expect((await score(w, ms[0].refereeId!, ms[0].id, { action: 'game', a: 5, b: 11 })).status).toBe(200);
    const r = await score(w, w.admin.id, ms[0].id, { action: 'submit', score1: 3, score2: 0 });
    expect([r.status, r.data.status, r.data.score1, r.data.score2, r.data.games]).toEqual([200, 'finished', 3, 0, []]);
    expect((await score(w, w.chief.id, ms[1].id, total)).status).toBe(200);
    expect((await score(w, w.secretary.id, ms[2].id, total)).status).toBe(200);
  }, 120_000);

  it('a normal tournament still needs table referees', async () => {
    await expect(scheduledWorld({ format: 'groups', groupSize: 4, players: 4, refs: 0 })).rejects.toThrow(/судей стола/);
  }, 60_000);
});

describe('separate application intake', () => {
  it('a table referee applies by the table intake, other positions each by its own switch', async () => {
    const admin = await makeUser({ name: 'Админ', roles: ['federation_admin'] });
    const t = await tournament(admin.id, { name: 'Кубок', status: 'open', format: 'groups', groupSize: 4 });
    const ref = await makeUser({ name: 'Судья', roles: ['referee'] });
    const apply = (positions: string[]) => callJson(roster.myApplicationPostRoute, { user: ref.id, body: { positions }, params: { pk: t.id } });
    const set = (data: Partial<typeof tournaments.$inferInsert>) => db().update(tournaments).set(data).where(eq(tournaments.id, t.id));

    expect((await apply(['referee'])).status).toBe(400);
    await set({ brigadeRecruitmentPositions: ['chief_secretary'] });
    const r1 = await apply(['referee']);
    expect([r1.status, r1.data.detail]).toEqual([400, 'Приём заявок судей стола закрыт.']);
    // Должность бригады принимает заявки только своим переключателем: секретарь открыт, заместитель — нет.
    const closed = await apply(['deputy_chief_referee']);
    expect([closed.status, closed.data.detail]).toEqual([400, 'На эту должность заявки не принимаются.']);
    const r2 = await apply(['chief_secretary']);
    expect(r2.status).toBe(201);
    expect(r2.data.positions).toEqual(['chief_secretary']);

    // Без судей стола приём судей стола закрыт, даже если включён.
    const t2 = await tournament(admin.id, { name: 'Любители', status: 'open', format: 'groups', groupSize: 4, noTableReferees: true, refereeRecruitmentOpen: true });
    const r3 = await callJson(roster.myApplicationPostRoute, { user: ref.id, body: { positions: ['referee'] }, params: { pk: t2.id } });
    expect([r3.status, r3.data.detail]).toEqual([400, 'Приём заявок судей закрыт.']);
  });
});
