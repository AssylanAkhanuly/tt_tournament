import { randomUUID } from 'node:crypto';

import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { ratingRatingprofile as profiles, siteDocument, siteLeader, siteNews, sitePartner, tournamentsTournament as tournaments } from '../db/schema';
import { getOrCreateProfile } from '../rating/services';
import { withTestDatabase } from '../testing/db';
import { RATING_TABLES, player, tournament } from '../testing/rating';
import { siteSearch } from './search';

/* Поиск по сайту ✳ (03.12.2026, search.ts; SITE.md): находит только то, что гость видит на сайте. */

withTestDatabase([...RATING_TABLES, 'site_news', 'site_document', 'site_leader', 'site_partner']);

const titles = async (q: string) => Object.fromEntries((await siteSearch(db(), q)).map((g) => [g.key, g.hits.map((h) => h.title)]));

async function news(title: string, extra: Partial<typeof siteNews.$inferInsert> = {}) {
  await db().insert(siteNews).values({ id: randomUUID(), slug: randomUUID(), title, publishedOn: '2026-12-01', isPublished: true, lang: 'ru', ...extra });
}

describe('site search', () => {
  it('news: published Russian only, by title and lead', async () => {
    await news('Кубок Астаны: итоги');
    await news('Чемпионат', { lead: 'Финал — кубок разыграли в Алматы' });
    await news('Кубок — черновик', { isPublished: false });
    await news('Кубок по-казахски', { lang: 'kz' });
    expect((await titles('кубок')).news?.sort()).toEqual(['Кубок Астаны: итоги', 'Чемпионат']);
  });

  it('tournaments: by the published version only — no drafts, no unpublished edits', async () => {
    const owner = await player('Организатор');
    await tournament(owner.id, { name: 'Кубок черновик', status: 'open', startsAt: '2026-12-15T05:00:00Z' }, { draft: true });
    const t = await tournament(owner.id, { name: 'Кубок Астаны', status: 'open', startsAt: '2026-12-20T05:00:00Z', city: 'Астана' });
    await db().update(tournaments).set({ name: 'Кубок Тайный' }).where(eq(tournaments.id, t.id));
    const groups = await siteSearch(db(), 'кубок');
    const hits = groups.find((g) => g.key === 'competitions')?.hits ?? [];
    expect(hits.map((h) => [h.title, h.href])).toEqual([['Кубок Астаны', `/competitions/${t.id}`]]);
    expect(await titles('тайный')).toEqual({});
  });

  it('athletes: as on the public rating list, without removed and inactive', async () => {
    const mk = async (name: string, extra: Partial<typeof profiles.$inferInsert> = {}) => {
      const u = await player(name);
      await getOrCreateProfile(db(), u.id, { sex: 'm', region: 'Алматы', birthYear: 2001 });
      await db().update(profiles).set({ value: '30.00', status: 'active', ...extra }).where(eq(profiles.userId, u.id));
      return u;
    };
    const u = await mk('Ахметов Ерлан Серикович');
    await mk('Ахметов Удалённый', { removedAt: new Date().toISOString() });
    await mk('Ахметов Неактивный', { status: 'inactive' });
    const group = (await siteSearch(db(), 'ахметов')).find((g) => g.key === 'athletes');
    expect(group?.hits).toEqual([{ id: u.id, title: 'АХМЕТОВ Ерлан Серикович', href: `/rating/${u.id}`, meta: '2001 · Алматы' }]);
  });

  it('documents, leaders and partners: published only', async () => {
    const docId = randomUUID();
    await db().insert(siteDocument).values([
      { id: docId, title: 'Положение о рейтинге', publishedOn: '2026-01-10', file: 'site/documents/rating.pdf', isPublished: true },
      { id: randomUUID(), title: 'Положение — черновик', publishedOn: '2026-01-10', file: 'site/documents/d.pdf', isPublished: false },
    ]);
    await db().insert(siteLeader).values([
      { id: randomUUID(), lastName: 'Касымбек', firstName: 'Женис Махмудович', position: 'Президент', isPublished: true },
      { id: randomUUID(), lastName: 'Скрытый', position: 'Президент', isPublished: false },
    ]);
    await db().insert(sitePartner).values({ id: randomUUID(), name: 'Halyk', category: 'official', isPublished: true });
    const all = await siteSearch(db(), 'положение');
    expect(all[0]).toMatchObject({ key: 'documents', hits: [{ title: 'Положение о рейтинге', href: `/api/site/documents/${docId}/file/` }] });
    expect(await titles('президент')).toEqual({ leaders: ['Касымбек Женис Махмудович'] });
    expect(await titles('halyk')).toEqual({ partners: ['Halyk'] });
  });

  it('a one-letter query finds nothing', async () => {
    await news('А');
    expect(await siteSearch(db(), 'а')).toEqual([]);
  });
});
