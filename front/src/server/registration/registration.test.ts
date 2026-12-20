import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { auditEntry, notificationsNotification, playerRegistration, usersUser } from '../db/schema';
import { read } from '../files/storage';
import { withTestDatabase } from '../testing/db';
import { makeUser } from '../testing/factories';
import { call, callJson } from '../testing/http';
import { PNG, signupForm } from '../testing/registration';
import { meRoute } from '../users/routes';
import { signupRoute } from '../users/signup';
import { applicationsRoute, participantAddRoute } from '../tournaments/roster';
import { myEntryRoute } from '../tournaments/myEntry';
import { RATING_TABLES, tournament } from '../testing/rating';
import { decideRoute, fileRoute, listRoute, myPostRoute, myRoute } from './routes';
import { extensionOf, FILE_MAX, readIdentity, readPersonal } from './rules';

/* Регистрация спортсмена с документом ✳ (20.12.2026, ACCESS.md «Регистрация спортсмена»): спортсмен входит сразу, но не
   подтверждён; решает только технический специалист и только ту подачу, которую видел; документ видят двое. */

withTestDatabase([...RATING_TABLES, 'player_registration', 'audit_entry', 'notifications_notification', 'tournaments_publication']);

const register = async (fields: Record<string, string | File> = {}) => callJson(signupRoute, { form: signupForm(fields) });
const registered = async (email = 'player@fnt.kz') => (await register({ email })).data.id as string;
const rowOf = async (id: string) => (await db().select().from(playerRegistration).where(eq(playerRegistration.userId, id)))[0];
const technician = () => makeUser({ name: 'Техников Тимур', roles: ['technician'] });
const listed = async (user: string) => (await callJson(listRoute, { user })).data as { id: string; submittedAt: string }[];
const decide = (user: string, pk: string, body: Record<string, unknown>) => callJson(decideRoute, { user, body, params: { pk } });

describe('what the player states', () => {
  const ok = { birth_date: '2008-03-14', sex: 'm', region: 'Алматы', truthful: 'true' };

  it('every field is required, the date must be real and not in the future', () => {
    expect(readPersonal(ok, '2026-12-20').value).toEqual({ birthDate: '2008-03-14', sex: 'm', region: 'Алматы' });
    expect(Object.keys(readPersonal({}, '2026-12-20').errors).sort()).toEqual(['birth_date', 'region', 'sex', 'truthful']);
    for (const birth_date of ['2008-02-30', '1919-12-31', '2026-12-21']) expect(readPersonal({ ...ok, birth_date }, '2026-12-20').errors.birth_date).toBeTruthy();
    expect(readPersonal({ ...ok, truthful: 'false' }, '2026-12-20').errors.truthful).toBeTruthy();
  });

  it('the file type comes from its content, not its name', () => {
    expect(extensionOf(PNG)).toBe('.png');
    expect(readIdentity({ name: 'passport.pdf', data: new TextEncoder().encode('<html>') }).errors.identity).toEqual(['Нужен PDF, JPG или PNG.']);
    expect(readIdentity({ name: 'big.png', data: new Uint8Array(FILE_MAX + 1) }).errors.identity).toEqual(['Файл больше 4 МБ.']);
    expect(readIdentity(null).errors.identity).toEqual(['Приложите документ.']);
  });
});

describe('signing up', () => {
  it('lets the player in at once, unconfirmed, and keeps the document under a name that says nothing', async () => {
    const id = await registered();
    expect((await callJson(meRoute, { user: id })).data.registration).toBe('pending');
    const row = await rowOf(id);
    expect(row).toMatchObject({ birthDate: '2008-03-14', sex: 'm', region: 'Алматы', status: 'pending' });
    expect(row.identityFile).toMatch(/^registrations\/[0-9a-f-]{36}\.png$/);
    expect(await read(row.identityFile)).toEqual(PNG);
  });

  it('without the document or the truthfulness tick no account appears', async () => {
    const form = signupForm({ truthful: 'false' });
    form.delete('identity');
    const r = await callJson(signupRoute, { form });
    expect([r.status, Object.keys(r.data).sort()]).toEqual([400, ['identity', 'truthful']]);
    expect(await db().select().from(usersUser)).toHaveLength(0);
  });

  it('an account made another way has nothing to confirm', async () => {
    const u = await makeUser({ roles: ['player'] });
    expect((await callJson(meRoute, { user: u.id })).data.registration).toBeNull();
    expect((await callJson(myRoute, { user: u.id })).data).toEqual({ registration: null });
  });
});

describe('the document and the queue', () => {
  it('are closed to everyone but the player himself and the technician', async () => {
    const id = await registered();
    const admin = await makeUser({ roles: ['federation_admin'], isStaff: true });
    const other = await registered('other@fnt.kz');
    const tech = await technician();
    const file = async (user: string | null) => (await call(fileRoute, { user, params: { pk: id } })).status;
    expect([await file(null), await file(other), await file(admin.id), await file(id), await file(tech.id)]).toEqual([401, 403, 403, 200, 200]);
    expect((await callJson(listRoute, { user: admin.id })).status).toBe(403);
    expect((await listed(tech.id)).map((r) => r.id)).toEqual([id, other]);
    expect((await decide(id, id, { decision: 'confirm' })).status).toBe(403);
  });
});

describe('tournaments before the approval', () => {
  it('are closed: neither the player nor the organiser enters him; after the approval he applies', async () => {
    const admin = await makeUser({ roles: ['federation_admin'], isStaff: true });
    const t = await tournament(admin.id, { status: 'open', applicantKinds: ['self'], playerRecruitmentOpen: true });
    const id = await registered();
    const tech = await technician();
    const apply = () => callJson(applicationsRoute, { user: id, params: { pk: t.id }, body: { as: 'self', athlete_ids: [id] } });
    const entry = async () => (await callJson(myEntryRoute, { user: id, params: { pk: t.id } })).data;

    expect(await entry()).toMatchObject({ can_apply: false, closed: 'Профиль не подтверждён.' });
    const refused = await apply();
    expect([refused.status, refused.data.errors.map((e: { detail: string }) => e.detail)]).toEqual([400, ['Профиль не подтверждён.']]);
    const added = await callJson(participantAddRoute, { user: admin.id, params: { pk: t.id }, body: { user_id: id } });
    expect([added.status, added.data.detail]).toEqual([400, 'Профиль не подтверждён.']);

    const [{ submittedAt }] = await listed(tech.id);
    await decide(tech.id, id, { decision: 'confirm', submittedAt });
    expect((await entry()).can_apply).toBe(true);
    expect((await apply()).status).toBe(201);
  });
});

describe('the decision', () => {
  it('confirms once, tells the player and leaves a journal line', async () => {
    const id = await registered();
    const tech = await technician();
    const [{ submittedAt }] = await listed(tech.id);
    expect((await decide(tech.id, id, { decision: 'confirm', submittedAt })).status).toBe(200);
    expect((await callJson(meRoute, { user: id })).data.registration).toBe('confirmed');
    expect((await decide(tech.id, id, { decision: 'confirm', submittedAt })).data.detail).toBe('По регистрации уже есть решение.');
    expect((await db().select().from(notificationsNotification)).map((n) => [n.userId, n.title])).toEqual([[id, 'Профиль подтверждён']]);
    const log = await db().select().from(auditEntry).where(eq(auditEntry.action, 'registration_confirmed'));
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ actorId: tech.id, actorRole: 'technician', subjectId: id });
  });

  it('a return needs words; the player fixes the data and only the new version can be confirmed', async () => {
    const id = await registered();
    const tech = await technician();
    const [{ submittedAt: first }] = await listed(tech.id);
    const before = await rowOf(id);
    const fix = (fields: Record<string, string | File>) => callJson(myPostRoute, { user: id, form: signupForm(fields) });
    expect((await fix({})).data.detail).toBe('Данные сейчас не правятся.');
    expect((await decide(tech.id, id, { decision: 'changes', comment: ' ', submittedAt: first })).data.comment).toEqual(['Напишите, что исправить.']);
    expect((await decide(tech.id, id, { decision: 'changes', comment: 'Год рождения другой', submittedAt: first })).status).toBe(200);
    expect((await callJson(myRoute, { user: id })).data.registration).toMatchObject({ status: 'changes', comment: 'Год рождения другой', decidedBy: null });

    expect((await fix({ birth_date: '2007-03-14' })).data.registration).toMatchObject({ status: 'pending', birthDate: '2007-03-14', comment: '' });
    expect(await read(before.identityFile)).toBeNull(); // прежний документ заменён — и стёрт
    const stale = await decide(tech.id, id, { decision: 'confirm', submittedAt: first });
    expect([stale.status, stale.data.detail]).toEqual([409, 'Данные изменились — откройте карточку заново.']);
    const [{ submittedAt: second }] = await listed(tech.id);
    expect((await decide(tech.id, id, { decision: 'confirm', submittedAt: second })).status).toBe(200);
  });

  it('a technician who plays cannot confirm himself', async () => {
    const id = await registered();
    const { grant } = await import('../testing/factories');
    await grant(id, 'technician');
    const [{ submittedAt }] = await listed(id);
    expect((await decide(id, id, { decision: 'confirm', submittedAt })).status).toBe(403);
  });
});
