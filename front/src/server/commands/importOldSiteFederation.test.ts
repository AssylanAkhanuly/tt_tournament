import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { siteLeader, sitePartner } from '../db/schema';
import { publishedLeaders } from '../site/leaders';
import { publishedPartners } from '../site/partners';
import { siteSettings } from '../site/settings';
import { withTestDatabase } from '../testing/db';
import { importOldSiteFederation, OLD_PARTNERS } from './importOldSiteFederation';

/* Перенос руководства, партнёров и контактов со старого сайта ✳ (03.12.2026, SITE.md). */

withTestDatabase(['site_leader', 'site_partner', 'site_setting']);

const run = () => importOldSiteFederation(db(), {}, () => undefined);

describe('import_old_site_federation', () => {
  it('fills leaders in the site order, partners by category and contacts; images without --media stay on the old site', async () => {
    await run();
    const leaders = await publishedLeaders(db());
    expect(leaders.map((l) => [l.lastName, l.position])).toEqual([
      ['Касымбек', 'Президент'], ['Калигожин', 'Вице-президент'], ['Пак', 'Генеральный секретарь'], ['Ахметов', 'Исполнительный директор'],
    ]);
    expect(leaders[1].photo).toBe('https://ttfrk.kz/assets/img/federation/10.jpeg');
    const groups = await publishedPartners(db());
    expect(groups.map((g) => [g.category, g.partners.length])).toEqual([['general', 2], ['official', 5], ['media', 3], ['cooperation', 4]]);
    expect(groups[0].partners.map((p) => p.name)).toEqual(['Samruk-Kazyna', 'Sport Qory']);
    const s = await siteSettings(db());
    expect(s.contacts).toMatchObject({ email: 'office@ttfrk.kz', phones: ['+7 (7172) 28 00 25', '+7 (7172) 76 96 29'] });
    expect(s.social.facebook).toBe('https://www.facebook.com/TTFRK');
  });

  it('a repeat adds nothing and keeps what the admin changed', async () => {
    await run();
    await db().update(siteLeader).set({ position: 'Президент федерации' }).where(eq(siteLeader.lastName, 'Касымбек'));
    await db().delete(sitePartner).where(eq(sitePartner.name, 'ERG'));
    await run();
    expect((await db().select().from(siteLeader)).length).toBe(4);
    expect((await publishedLeaders(db()))[0].position).toBe('Президент федерации');
    // Удалённый администратором партнёр заводится снова — перенос заполняет недостающее.
    expect((await db().select().from(sitePartner)).length).toBe(OLD_PARTNERS.length);
  });
});
