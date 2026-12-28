import { describe, expect, it } from 'vitest';

import { pairNews, type PairNews } from './newsPairs';

/* Русская и казахская версии одной новости старого сайта ✳ 28.12.2026 (newsPairs.ts). */

const n = (sourceId: number, lang: string, title: string, body: string, publishedOn = '2026-12-19'): PairNews => ({ id: `${lang}-${sourceId}`, sourceId, lang, title, body: `<p>${body}</p>`, publishedOn });

const NEWS = [
  n(10, 'ru', 'Алан Курмангалиев в четвертьфинале', 'Алан Курмангалиев обыграл в Дюссельдорфе Дмитрия Овчарова 3:1 (11:8, 9:11, 11:6, 11:4).'),
  n(11, 'kz', 'Қорытынды тур', 'Астанада Суперлиганың қорытынды туры басталды, 12 команда қатысады.'),
  n(12, 'ru', 'Заключительный тур', 'В Астане начался заключительный тур Суперлиги, участвуют 12 команд.'),
  n(13, 'kz', 'Алан Құрманғалиев ширек финалда', 'Алан Құрманғалиев Дюссельдорфта Дмитрий Овчаровты 3:1 (11:8, 9:11, 11:6, 11:4) есебімен ұтты.'),
  n(14, 'ru', 'Семинар судей', 'В Шымкенте прошёл семинар для судей второй категории.'),
];

describe('pairNews', () => {
  it('matches by names and scores, not by neighbourhood', () => {
    expect(pairNews(NEWS)).toContainEqual(expect.objectContaining({ ru: 'ru-10', kz: 'kz-13' }));
    expect(pairNews(NEWS).some((p) => p.ru === 'ru-14')).toBe(false);
  });

  it('a story published weeks later is not a translation', () => {
    expect(pairNews(NEWS.map((x) => (x.id === 'kz-13' ? { ...x, publishedOn: '2027-02-01' } : x))).some((p) => p.kz === 'kz-13')).toBe(false);
  });
});
