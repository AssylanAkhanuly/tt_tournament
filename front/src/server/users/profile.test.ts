import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { auditEntry, usersUser } from '../db/schema';
import { withTestDatabase } from '../testing/db';
import { makeUser } from '../testing/factories';
import { callJson } from '../testing/http';
import { myProfilePatchRoute, myProfileRoute } from './profile';
import { avatarDeleteRoute } from './routes';

/* Свои данные ✳ (30.11.2026, flows/14 Э14.9, flows/00j Э0.8; ACCESS.md «Свои данные»): человек меняет
   себе телефон и почту, изменение — в журнал; ФИО и рейтинговые поля этой ручкой не меняются. */

withTestDatabase(['users_user', 'users_role', 'rating_ratingprofile', 'audit_entry', 'clubs_clubadmin']);

const patch = (user: string, body: Record<string, unknown>) => callJson(myProfilePatchRoute, { user, method: 'PATCH', body });
const log = () => db().select().from(auditEntry).orderBy(auditEntry.id);
const reread = async (id: string) => (await db().select().from(usersUser).where(eq(usersUser.id, id)))[0];

describe('my contacts', () => {
  it('reads own data: a service label is not a phone', async () => {
    const u = await makeUser({ name: 'Спортсменов Сергей', email: 'me@fnt.kz', phone: 'self-abc', roles: ['player'] });
    expect((await callJson(myProfileRoute, { user: u.id })).data).toMatchObject({ name: 'Спортсменов Сергей', email: 'me@fnt.kz', phone: null, avatar: null, region: '' });
    expect((await callJson(myProfileRoute, {})).status).toBe(401);
  });

  it('changes phone and email; the journal gets «was → became» under the player role; the name is not touched', async () => {
    const u = await makeUser({ name: 'Спортсменов Сергей', email: 'old@fnt.kz', phone: '+77010000001', roles: ['player'] });
    const res = await patch(u.id, { email: ' New@FNT.kz ', phone: '+7 (701) 222-33-44', name: 'Чужое имя' });
    expect(res.status).toBe(200);
    expect(res.data).toMatchObject({ email: 'new@fnt.kz', phone: '+77012223344', name: 'Спортсменов Сергей' });
    expect((await reread(u.id)).name).toBe('Спортсменов Сергей');
    const [e] = await log();
    expect([e.action, e.category, e.actorId, e.actorRole, e.subjectId]).toEqual(['contacts_changed', 'accounts', u.id, 'player', u.id]);
    expect(e.details).toEqual([
      { label: 'Телефон', before: '+77010000001', after: '+77012223344' },
      { label: 'Почта', before: 'old@fnt.kz', after: 'new@fnt.kz' },
    ]);
  });

  it('nothing changed — no journal row', async () => {
    const u = await makeUser({ email: 'same@fnt.kz', phone: '+77010000002', roles: ['referee'] });
    expect((await patch(u.id, { email: 'same@fnt.kz', phone: '+77010000002' })).status).toBe(200);
    expect(await log()).toHaveLength(0);
  });

  it('someone else’s phone or email, a bad format and removing the login email are refused per field', async () => {
    await makeUser({ email: 'taken@fnt.kz', phone: '+77019999999' });
    const u = await makeUser({ email: 'me@fnt.kz', phone: '+77010000003' });
    expect((await patch(u.id, { email: 'TAKEN@fnt.kz', phone: '+77019999999' })).data).toEqual({
      email: ['Эта почта уже у другой учётной записи.'], phone: ['Этот телефон уже у другой учётной записи.'],
    });
    expect((await patch(u.id, { email: 'not-an-email', phone: '12' })).data).toEqual({
      email: ['Почта — в виде name@example.kz.'], phone: ['Телефон — цифрами, например +77011234567.'],
    });
    expect((await patch(u.id, { email: '', phone: '+77010000003' })).data).toEqual({ email: ['Почтой входят в систему — её не убрать.'] });
    expect((await reread(u.id)).email).toBe('me@fnt.kz');
    expect(await log()).toHaveLength(0);
  });

  it('a phone can be removed: a unique service label replaces it, the screen sees no phone', async () => {
    const u = await makeUser({ email: 'me2@fnt.kz', phone: '+77010000004' });
    const res = await patch(u.id, { email: 'me2@fnt.kz', phone: '' });
    expect(res.data.phone).toBeNull();
    expect((await reread(u.id)).phone).toMatch(/^self-[0-9a-f]{12}$/);
    expect((await log())[0].details).toEqual([{ label: 'Телефон', before: '+77010000004', after: null }]);
  });

  it('removing a photo that is not there writes nothing', async () => {
    const u = await makeUser({ email: 'me3@fnt.kz' });
    expect((await callJson(avatarDeleteRoute, { user: u.id, method: 'DELETE' })).status).toBe(200);
    expect(await log()).toHaveLength(0);
  });
});
