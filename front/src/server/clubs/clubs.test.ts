import { describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { notificationsNotification } from '../db/schema';
import { issue } from '../auth/jwt';
import { withTestDatabase } from '../testing/db';
import { cookieHeader, makeUser } from '../testing/factories';
import * as notifications from '../notifications/routes';
import * as clubs from './routes';

/* Клубы и уведомления ✳ (29.11.2026, перенос back/clubs, back/notifications). */

withTestDatabase(['users_user', 'clubs_club', 'clubs_clubadmin', 'clubs_clubtable', 'notifications_notification', 'tournaments_tournament']);

type Route = (r: Request, c: never) => Promise<Response>;
const as = async (userId: string | null): Promise<Record<string, string>> => (userId ? { access_token: await issue(userId, "access") } : {});
async function call(route: Route, opts: { user?: string | null; method?: string; body?: unknown; params?: Record<string, string>; url?: string } = {}) {
  const jar = await as(opts.user ?? null);
  const request = new Request(opts.url ?? 'http://test/api/clubs/', {
    method: opts.method ?? 'GET',
    headers: { Cookie: cookieHeader(jar), 'Content-Type': 'application/json' },
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
  return route(request, { params: Promise.resolve(opts.params ?? {}) } as never);
}

describe('clubs', () => {
  it('only staff creates a club; the creator becomes its admin', async () => {
    const staff = await makeUser({ isStaff: true });
    const plain = await makeUser();
    expect((await call(clubs.createRoute as Route, { user: plain.id, method: 'POST', body: { name: 'Клуб' } })).status).toBe(403);
    expect((await call(clubs.createRoute as Route, { method: 'POST', body: { name: 'Клуб' } })).status).toBe(401);
    expect((await call(clubs.createRoute as Route, { user: staff.id, method: 'POST', body: { name: '  ' } })).status).toBe(400);
    const created = await call(clubs.createRoute as Route, { user: staff.id, method: 'POST', body: { name: ' Атлант ' } });
    expect(created.status).toBe(201);
    const club = await created.json();
    expect(club).toMatchObject({ name: 'Атлант', description: '', admin_count: 1, table_count: 0, tournament_count: 0, is_admin: true, photo: null });
    const list = await (await call(clubs.listRoute as Route)).json();
    expect(list.map((c: { name: string; is_admin: boolean }) => [c.name, c.is_admin])).toEqual([['Атлант', false]]);
  });

  it('tables: numbers are positive and unique, inactive ones are not counted', async () => {
    const staff = await makeUser({ isStaff: true });
    const club = await (await call(clubs.createRoute as Route, { user: staff.id, method: 'POST', body: { name: 'К' } })).json();
    const add = (body: unknown) => call(clubs.tableCreateRoute as Route, { user: staff.id, method: 'POST', body, params: { pk: club.id } });
    expect((await add({ number: 0 })).status).toBe(400);
    const t1 = await (await add({ number: 1 })).json();
    expect(t1.display_name).toBe('Стол 1');
    expect(await (await add({ number: 1 })).json()).toEqual({ detail: 'Стол №1 уже существует в этом клубе.' });
    await add({ number: 2, name: 'Центральный' });
    await call(clubs.tablePatchRoute as Route, { user: staff.id, method: 'PATCH', body: { is_active: false }, params: { pk: club.id, tableId: String(t1.id) } });
    const detail = await (await call(clubs.detailRoute as Route, { params: { pk: club.id } })).json();
    expect(detail.table_count).toBe(1);
    const all = await (await call(clubs.tablesRoute as Route, { params: { pk: club.id } })).json();
    expect(all.map((t: { display_name: string }) => t.display_name)).toEqual(['Стол 1', 'Центральный']);
  });

  it('admins: added by phone, the last one cannot be removed, others cannot edit', async () => {
    const staff = await makeUser({ isStaff: true });
    const other = await makeUser({ phone: '+77075550000' });
    const club = await (await call(clubs.createRoute as Route, { user: staff.id, method: 'POST', body: { name: 'К' } })).json();
    expect((await call(clubs.patchRoute as Route, { user: other.id, method: 'PATCH', body: { name: 'X' }, params: { pk: club.id } })).status).toBe(403);
    const added = await call(clubs.adminAddRoute as Route, { user: staff.id, method: 'POST', body: { phone: '+77075550000' }, params: { pk: club.id } });
    expect(added.status).toBe(201);
    expect((await call(clubs.adminAddRoute as Route, { user: staff.id, method: 'POST', body: { phone: '+77075550000' }, params: { pk: club.id } })).status).toBe(200);
    expect((await call(clubs.patchRoute as Route, { user: other.id, method: 'PATCH', body: { description: 'новое' }, params: { pk: club.id } })).status).toBe(200);
    const list = await (await call(clubs.adminsRoute as Route, { user: staff.id, params: { pk: club.id } })).json();
    expect(list).toHaveLength(2);
    const [first, second] = list;
    expect((await call(clubs.adminRemoveRoute as Route, { user: staff.id, method: 'DELETE', params: { pk: club.id, adminId: String(second.id) } })).status).toBe(204);
    const last = await call(clubs.adminRemoveRoute as Route, { user: staff.id, method: 'DELETE', params: { pk: club.id, adminId: String(first.id) } });
    expect(await last.json()).toEqual({ detail: 'Нельзя удалить последнего администратора клуба.' });
  });

  it('an unknown club is 404', async () => {
    expect((await call(clubs.detailRoute as Route, { params: { pk: '00000000-0000-0000-0000-000000000000' } })).status).toBe(404);
    expect((await call(clubs.detailRoute as Route, { params: { pk: 'nope' } })).status).toBe(404);
  });
});

describe('notifications', () => {
  it('lists own notifications with the unread count and marks them read', async () => {
    const me = await makeUser();
    const other = await makeUser();
    const row = (userId: string, title: string, isRead = false) => ({
      userId, type: 'match_ready', title, body: '', tournamentId: null, matchKind: '', matchId: null, tableNumber: null, isRead,
      createdAt: new Date(Date.now() + title.length).toISOString(),
    });
    const [a] = await db().insert(notificationsNotification).values([row(me.id, 'a'), row(me.id, 'bb', true), row(me.id, 'ccc'), row(other.id, 'x')]).returning();
    const all = await (await call(notifications.listRoute as Route, { user: me.id, url: 'http://test/api/notifications/' })).json();
    expect(all.unread_count).toBe(2);
    expect(all.notifications.map((n: { title: string }) => n.title)).toEqual(['ccc', 'bb', 'a']);
    const unread = await (await call(notifications.listRoute as Route, { user: me.id, url: 'http://test/api/notifications/?unread=1' })).json();
    expect(unread.notifications).toHaveLength(2);
    expect(await (await call(notifications.readRoute as Route, { user: me.id, method: 'POST', body: { ids: [a.id] } })).json()).toEqual({ marked: 1 });
    expect(await (await call(notifications.readRoute as Route, { user: me.id, method: 'POST', body: { all: true } })).json()).toEqual({ marked: 1 });
    expect((await call(notifications.listRoute as Route)).status).toBe(401);
  });
});
