/* Снимки карточек «Заявить команду» ✳ (29.12.2026, просьба владельца продукта: «фон — изображением»): настоящие снимки
   федерации, те же, что на сайте, — без нарисованных и сгенерированных людей. Категория и её лиги — со спортсменами своего
   пола. Лиг больше, чем снимков, — идут по кругу. */

import type { LeagueGender } from '@/entities/league';

const at = (name: string) => `/landing/${name}.webp`;

export const SEASON_PHOTO = at('hero/slide-hall');

const CATEGORY: Record<LeagueGender, string> = { m: at('hero/slide-rating'), f: at('copy/rally') };
const LEAGUES: Record<LeagueGender, string[]> = {
  m: [at('more/teams'), at('page/hall'), at('more/competitions'), at('page/rally')],
  f: [at('page/focus'), at('copy/rally')],
};

export const categoryPhoto = (gender: LeagueGender) => CATEGORY[gender];
export const leaguePhoto = (gender: LeagueGender, i: number) => LEAGUES[gender][i % LEAGUES[gender].length];
