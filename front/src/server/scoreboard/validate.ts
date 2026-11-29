/* Проверка тела PUT табло — то же, что делал `ScoreboardSerializer` (back/scoreboard/serializers.py):
   те же поля, пределы и выбор значений, ошибки — в форме DRF (`{поле: [текст]}`, у сторон — вложенно).
   Строки обрезаются по краям до проверки длины, как у `CharField` DRF (`trim_whitespace`). */

import { bool, choice, fields, int, nested, text } from '../http/fields';

export const MAX_GAMES = 9;
export const MAX_POINTS = 99;
export const CARDS = ['', 'yellow', 'red'] as const;
export const MODES = ['single', 'doubles', 'team'] as const;
export const SERVERS = ['', 'left1', 'left2', 'right1', 'right2'] as const;
export const BEST_OF = [5, 7] as const;
export const LANGS = ['ru', 'en'] as const;

export interface SideInput {
  name: string;
  name2: string;
  country: string;
  games: number;
  points: number;
  timeout: boolean;
  card: string;
}

export interface BoardInput {
  mode: string;
  first_server: string;
  match_label: string;
  round_label: string;
  best_of: number;
  status_lang: string;
  status_override: string | null;
  visible: boolean;
  left: SideInput;
  right: SideInput;
  team: { left: number; right: number; left_name: string; right_name: string };
}

const side = nested<SideInput>({
  name: text(40),
  name2: text(40),
  country: text(3),
  games: int(0, MAX_GAMES),
  points: int(0, MAX_POINTS),
  timeout: bool,
  card: choice(CARDS),
});

const team = nested<BoardInput['team']>({
  left: int(0, MAX_GAMES),
  right: int(0, MAX_GAMES),
  left_name: text(24),
  right_name: text(24),
});

export function validateBoard(data: unknown) {
  return fields<BoardInput>(data, {
    mode: choice(MODES),
    first_server: choice(SERVERS),
    match_label: text(12),
    round_label: text(16),
    best_of: choice(BEST_OF),
    status_lang: choice(LANGS),
    status_override: text(24, true),
    visible: bool,
    left: side,
    right: side,
    team,
  });
}
