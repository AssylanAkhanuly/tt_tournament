import { desc } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import { auditListRoute } from '../audit/routes';
import { db } from '../db/client';
import { auditEntry, siteFeedback } from '../db/schema';
import { withTestDatabase } from '../testing/db';
import { makeUser } from '../testing/factories';
import { callJson, type Route } from '../testing/http';
import { invitationsListRoute } from '../users/invitations';
import { publishedBanners } from './banners';
import * as contacts from './contactsRoutes';
import { federationBlock } from './federationBlock';
import { FeedbackError, PER_IP, submitFeedback } from './feedback';
import { bannerRoutes, leaderRoutes, partnerRoutes } from './federationRoutes';
import { publishedLeaders } from './leaders';
import { publishedPartners } from './partners';
import { siteSettings } from './settings';

/* Руководство, партнёры, баннер, контакты, обращения ✳ (03.12.2026; collection.ts, settings.ts, feedback.ts;
   SITE.md «Руководство, партнёры, баннер, контакты, поиск»). */

withTestDatabase(['users_user', 'users_role', 'site_leader', 'site_partner', 'site_banner', 'site_setting', 'site_feedback', 'audit_entry']);

const lastAudit = async () => (await db().select().from(auditEntry).orderBy(desc(auditEntry.id)).limit(1))[0];

async function world() {
  const admin = await makeUser({ name: 'Администратор', roles: ['federation_admin'] });
  const chair = await makeUser({ name: 'Председатель', roles: ['gsk_chairman'] });
  const as = (route: Route, body?: unknown, params?: Record<string, string>, who = admin.id) =>
    callJson(route, { user: who, method: body === undefined ? 'GET' : 'POST', body, params });
  return { admin, chair, as };
}

describe('the federation admin and the technical admin manage site content', () => {
  it('a GSK chairman and a guest are refused everywhere', async () => {
    const w = await world();
    for (const r of [leaderRoutes, partnerRoutes, bannerRoutes]) {
      expect((await w.as(r.create, { last_name: 'Х', name: 'Х', title: 'Х' }, undefined, w.chair.id)).status).toBe(403);
      expect((await callJson(r.list, {})).status).toBe(401);
    }
    expect((await callJson(contacts.settingsGetRoute, { user: w.chair.id })).status).toBe(403);
    expect((await callJson(contacts.feedbackListRoute, {})).status).toBe(401);
  });

  it('a technical admin edits the site under his own role, but sees no feedback, journal or invitations', async () => {
    const w = await world();
    const tech = await makeUser({ name: 'Технический админ', roles: ['technical_admin'] });
    const made = await w.as(partnerRoutes.create, { name: 'Партнёр', category: 'general' }, undefined, tech.id);
    expect(made.status).toBe(201);
    expect((await w.as(partnerRoutes.publish, { published: true }, { id: made.data.id }, tech.id)).status).toBe(200);
    expect((await lastAudit()).actorRole).toBe('technical_admin');
    expect((await callJson(contacts.settingsGetRoute, { user: tech.id })).status).toBe(200);
    expect((await callJson(contacts.feedbackListRoute, { user: tech.id })).status).toBe(403);
    expect((await callJson(auditListRoute, { user: tech.id })).status).toBe(403);
    expect((await callJson(invitationsListRoute, { user: tech.id })).status).toBe(403);
  });
});

describe('leaders', () => {
  it('a new card is a draft at the end of the order; publishing shows it on the site and writes the journal', async () => {
    const w = await world();
    const a = await w.as(leaderRoutes.create, { last_name: 'Касымбек', first_name: 'Женис Махмудович', position: 'Президент' });
    expect(a.status).toBe(201);
    expect(a.data).toMatchObject({ last_name: 'Касымбек', is_published: false, order: 0 });
    const b = await w.as(leaderRoutes.create, { last_name: 'Пак', first_name: 'Данил Вячеславович', position: 'Генеральный секретарь' });
    expect(b.data.order).toBe(1);
    expect(await publishedLeaders(db())).toEqual([]);

    await w.as(leaderRoutes.publish, { published: true }, { id: a.data.id });
    await w.as(leaderRoutes.publish, { published: true }, { id: b.data.id });
    expect((await publishedLeaders(db())).map((l) => l.lastName)).toEqual(['Касымбек', 'Пак']);
    expect(await lastAudit()).toMatchObject({ action: 'leader_published', category: 'site', objectLabel: 'Пак Данил Вячеславович' });

    // «Ниже» у первого — меняются местами.
    const moved = await w.as(leaderRoutes.move, { delta: 1 }, { id: a.data.id });
    expect(moved.data.results.map((r: { last_name: string }) => r.last_name)).toEqual(['Пак', 'Касымбек']);
    expect((await publishedLeaders(db())).map((l) => l.lastName)).toEqual(['Пак', 'Касымбек']);
    // Крайнего выше не сдвинуть.
    expect((await w.as(leaderRoutes.move, { delta: -1 }, { id: b.data.id })).data.results[0].last_name).toBe('Пак');

    await w.as(leaderRoutes.publish, { published: false }, { id: b.data.id });
    expect((await publishedLeaders(db())).map((l) => l.lastName)).toEqual(['Касымбек']);
    expect((await lastAudit()).action).toBe('leader_unpublished');
  });

  it('surname is required, lengths are limited; an edit changes only what was sent', async () => {
    const w = await world();
    const bad = await w.as(leaderRoutes.create, { last_name: ' ', bio: 'x'.repeat(2001) });
    expect(bad.status).toBe(400);
    expect(Object.keys(bad.data).sort()).toEqual(['bio', 'last_name']);
    const r = await w.as(leaderRoutes.create, { last_name: 'Ахметов', position: 'Директор' });
    const edited = await callJson(leaderRoutes.update, { user: w.admin.id, method: 'PATCH', body: { position: 'Исполнительный директор' }, params: { id: r.data.id } });
    expect(edited.data).toMatchObject({ last_name: 'Ахметов', position: 'Исполнительный директор' });
  });

  it('deleting writes the journal and the card is gone', async () => {
    const w = await world();
    const r = await w.as(leaderRoutes.create, { last_name: 'Удаляемый' });
    await w.as(leaderRoutes.publish, { published: true }, { id: r.data.id });
    expect((await callJson(leaderRoutes.remove, { user: w.admin.id, method: 'DELETE', params: { id: r.data.id } })).status).toBe(204);
    expect(await lastAudit()).toMatchObject({ action: 'leader_deleted', objectLabel: 'Удаляемый' });
    expect((await callJson(leaderRoutes.detail, { user: w.admin.id, params: { id: r.data.id } })).status).toBe(404);
  });
});

describe('partners', () => {
  it('grouped by category in the TZ order, only published; order moves within the category', async () => {
    const w = await world();
    const mk = async (name: string, category: string) => {
      const r = await w.as(partnerRoutes.create, { name, category, url: 'https://example.kz' });
      await w.as(partnerRoutes.publish, { published: true }, { id: r.data.id });
      return r.data.id as string;
    };
    await mk('ITTF', 'cooperation');
    const halyk = await mk('Halyk', 'official');
    await mk('Samruk-Kazyna', 'general');
    await mk('ERG', 'official');
    const draft = await w.as(partnerRoutes.create, { name: 'Черновик', category: 'sponsor' });
    expect(draft.status).toBe(201);
    // ERG выше Halyk: сосед по категории, хотя между ними в общем порядке — Samruk.
    await w.as(partnerRoutes.move, { delta: 1 }, { id: halyk });
    const groups = await publishedPartners(db());
    expect(groups.map((g) => [g.label, g.partners.map((p) => p.name)])).toEqual([
      ['Генеральный партнёр', ['Samruk-Kazyna']],
      ['Официальные партнёры', ['ERG', 'Halyk']],
      ['Сотрудничество', ['ITTF']],
    ]);
  });

  it('category must be one of the six; the link must be http(s)', async () => {
    const w = await world();
    const r = await w.as(partnerRoutes.create, { name: 'X', category: 'friend', url: 'javascript:alert(1)' });
    expect(r.status).toBe(400);
    expect(Object.keys(r.data).sort()).toEqual(['category', 'url']);
  });
});

describe('banners', () => {
  it('the link may be a site path or http(s), never javascript:; published ones go to the landing in order', async () => {
    const w = await world();
    expect((await w.as(bannerRoutes.create, { title: 'X', link_url: 'javascript:alert(1)' })).status).toBe(400);
    expect((await w.as(bannerRoutes.create, { title: 'X', link_url: '//evil.example' })).status).toBe(400);
    const a = await w.as(bannerRoutes.create, { title: 'ТОП-12', link_url: '/competitions', link_label: 'Соревнования' });
    const b = await w.as(bannerRoutes.create, { title: 'Чемпионат Азии', link_url: 'https://ttfrk.kz' });
    expect(a.status).toBe(201);
    await w.as(bannerRoutes.publish, { published: true }, { id: b.data.id });
    await w.as(bannerRoutes.publish, { published: true }, { id: a.data.id });
    expect((await publishedBanners(db())).map((x) => x.title)).toEqual(['ТОП-12', 'Чемпионат Азии']);
    expect((await federationBlock(db())).banners[0]).toMatchObject({ title: 'ТОП-12', linkUrl: '/competitions', linkLabel: 'Соревнования' });
    expect(await lastAudit()).toMatchObject({ action: 'banner_published', objectLabel: 'ТОП-12' });
  });
});

describe('contacts settings', () => {
  const body = {
    contacts: { address: 'Астана, проспект Кабанбай батыра 47/1', phones: ['+7 (7172) 28 00 25', '+7 (7172) 76 96 29'], email: 'office@ttfrk.kz', lat: 51.09, lng: 71.4 },
    social: { facebook: 'https://www.facebook.com/TTFRK', instagram: 'https://www.instagram.com/ttfrk/' },
  };

  it('saved and read back; the journal keeps before → after, a repeat writes nothing', async () => {
    const w = await world();
    const r = await callJson(contacts.settingsPutRoute, { user: w.admin.id, method: 'PUT', body });
    expect(r.status).toBe(200);
    const s = await siteSettings(db());
    expect(s.contacts).toEqual(body.contacts);
    expect(s.social).toMatchObject({ facebook: 'https://www.facebook.com/TTFRK', youtube: '' });
    const log = await lastAudit();
    expect(log.action).toBe('site_contacts_changed');
    expect(log.details).toContainEqual({ label: 'Почта', before: null, after: 'office@ttfrk.kz' });

    await callJson(contacts.settingsPutRoute, { user: w.admin.id, method: 'PUT', body });
    expect((await db().select().from(auditEntry)).length).toBe(1);

    await callJson(contacts.settingsPutRoute, { user: w.admin.id, method: 'PUT', body: { ...body, contacts: { ...body.contacts, email: 'info@ttfrk.kz' } } });
    expect((await lastAudit()).details).toEqual([{ label: 'Почта', before: 'office@ttfrk.kz', after: 'info@ttfrk.kz' }]);
  });

  it('bad email, phone, half a point and javascript: links are refused with field errors', async () => {
    const w = await world();
    const r = await callJson(contacts.settingsPutRoute, {
      user: w.admin.id, method: 'PUT',
      body: { contacts: { email: 'office', phones: ['звоните'], lat: 51 }, social: { facebook: 'javascript:alert(1)' } },
    });
    expect(r.status).toBe(400);
    expect(Object.keys(r.data).sort()).toEqual(['contacts.email', 'contacts.lng', 'contacts.phones', 'social.facebook']);
    expect((await siteSettings(db())).contacts.email).toBe('');
  });
});

describe('feedback', () => {
  const ok = { name: 'Айгерим', email: 'a@example.kz', message: 'Как записать ребёнка в секцию?' };

  it('stored; the admin sees it as new and marks it handled', async () => {
    const w = await world();
    await submitFeedback(db(), ok, '10.0.0.1');
    const list = await callJson(contacts.feedbackListRoute, { user: w.admin.id, url: 'http://test/api/site/feedback/?state=new' });
    expect(list.data).toMatchObject({ count: 1, new_count: 1 });
    expect(list.data.results[0]).toMatchObject({ name: 'Айгерим', message: ok.message, handled_at: null });
    const id = list.data.results[0].id;
    const done = await callJson(contacts.feedbackPatchRoute, { user: w.admin.id, method: 'PATCH', body: { handled: true }, params: { id } });
    expect(done.data).toMatchObject({ handled_by: 'Администратор' });
    expect((await callJson(contacts.feedbackListRoute, { user: w.admin.id, url: 'http://test/api/site/feedback/?state=new' })).data.count).toBe(0);
  });

  it('the honeypot rejects and nothing is stored', async () => {
    await expect(submitFeedback(db(), { ...ok, website: 'http://spam.example' }, '10.0.0.2')).rejects.toMatchObject({ status: 400 });
    expect(await db().select().from(siteFeedback)).toEqual([]);
  });

  it(`more than ${PER_IP} messages from one address within the window are refused; another address still passes`, async () => {
    const t0 = new Date('2026-12-03T10:00:00Z');
    for (let i = 0; i < PER_IP; i++) await submitFeedback(db(), ok, '10.0.0.3', new Date(t0.getTime() + i * 1000));
    const err = await submitFeedback(db(), ok, '10.0.0.3', new Date(t0.getTime() + 60_000)).catch((e) => e);
    expect(err).toBeInstanceOf(FeedbackError);
    expect(err.status).toBe(429);
    await submitFeedback(db(), ok, '10.0.0.4', new Date(t0.getTime() + 60_000));
    // Через одиннадцать минут окно освободилось.
    await submitFeedback(db(), ok, '10.0.0.3', new Date(t0.getTime() + 11 * 60_000));
    expect((await db().select().from(siteFeedback)).length).toBe(PER_IP + 2);
  });

  it('name, a contact and a message are required; lengths are limited', async () => {
    const err = await submitFeedback(db(), { name: '', message: 'x'.repeat(3001) }, '10.0.0.5').catch((e) => e);
    expect(err.status).toBe(400);
    expect(Object.keys(err.errors).sort()).toEqual(['email', 'message', 'name']);
    const phone = await submitFeedback(db(), { name: 'Б', phone: 'нет', message: 'м' }, '10.0.0.5').catch((e) => e);
    expect(Object.keys(phone.errors)).toEqual(['phone']);
  });
});
