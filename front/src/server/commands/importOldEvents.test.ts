import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { siteEvent } from '../db/schema';
import { withTestDatabase } from '../testing/db';
import { importOldEvents, oldEventOf, regionOf } from './importOldEvents';

/* Перенос календаря старого сайта ✳ (03.12.2026, importOldEvents.ts; SITE.md). */

withTestDatabase(['site_event']);

const DUMP = `INSERT INTO \`events\` (\`id\`, \`begin\`, \`ending\`, \`status\`, \`name_ru\`, \`desc_ru\`, \`published\`) VALUES
(1,\t'2026-12-08',\t'2026-12-13',\t0,\t'Международный турнир «WTT Finals Hong Kong»',\t'{\\"location\\":\\"\\\\u0413\\\\u043e\\\\u043d\\\\u043a\\\\u043e\\\\u043d\\\\u0433\\"}',\t1),
(2,\t'2026-12-11',\t'2026-12-13',\t0,\t'Турнир сильнейших спортсменов ТОП – 12',\t'{\\"location\\":\\"г.Астана\\"}',\t1),
(3,\t'2026-06-29',\t'2026-07-05',\t0,\t'Первенство РК среди спортсменов 2013 г.р. и моложе',\t'{\\"location\\":\\"г. Кызылорда\\"}',\t0),
(4,\tNULL,\tNULL,\t0,\t'Без даты',\t'{}',\t1);
`;

describe('old site calendar', () => {
  it('regions of Kazakhstan are recognised, a country stays as is', () => {
    expect(regionOf('г. Алматы')).toBe('Алматы');
    expect(regionOf('г.Астана')).toBe('Астана');
    expect(regionOf('Карагандинская обл.')).toBe('Карагандинская область');
    expect(regionOf('Польша')).toBeNull();
  });

  it('a row becomes an event: place from JSON, category from the name; no start date — skipped', () => {
    expect(oldEventOf({ name_ru: 'Международный турнир «WTT»', begin: '2026-12-08', ending: '2026-12-13', desc_ru: '{"location":"Польша"}', published: 1 }))
      .toEqual({ title: 'Международный турнир «WTT»', startsOn: '2026-12-08', endsOn: '2026-12-13', place: 'Польша', region: 'Польша', category: 'international', published: true });
    expect(oldEventOf({ name_ru: 'Первенство 2013 г.р.', begin: '2026-06-29', ending: '2026-06-01', desc_ru: 'не json', published: 0 }))
      .toMatchObject({ endsOn: null, place: '', category: 'youth', published: false });
    expect(oldEventOf({ name_ru: 'Без даты', begin: null, ending: null, desc_ru: '{}', published: 1 })).toBeNull();
  });

  it('import is idempotent: the second run updates instead of duplicating', async () => {
    const file = path.join(mkdtempSync(path.join(tmpdir(), 'events-')), 'dump.sql');
    writeFileSync(file, DUMP);
    const lines: string[] = [];
    await importOldEvents(db(), {}, [file], (l) => lines.push(l));
    await importOldEvents(db(), {}, [file], (l) => lines.push(l));
    expect(lines).toEqual(['Строк в дампе: 4, с датой и названием: 3', 'Заведено: 3, обновлено: 0', 'Строк в дампе: 4, с датой и названием: 3', 'Заведено: 0, обновлено: 3']);
    const rows = (await db().select().from(siteEvent)).sort((a, b) => a.startsOn.localeCompare(b.startsOn));
    expect(rows.map((r) => [r.title, r.place, r.region, r.category, r.isPublished])).toEqual([
      ['Первенство РК среди спортсменов 2013 г.р. и моложе', 'г. Кызылорда', 'Кызылординская область', 'youth', false],
      ['Международный турнир «WTT Finals Hong Kong»', 'Гонконг', 'Гонконг', 'international', true],
      ['Турнир сильнейших спортсменов ТОП – 12', 'г.Астана', 'Астана', 'top12', true],
    ]);
  });
});
