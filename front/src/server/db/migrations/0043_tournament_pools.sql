-- «Подгруппы и финал» ✳ 30.12.2026 (ENGINE.md «Подгруппы и финал»): сколько подгрупп, сколько выходит из каждой, чем играется финал,
-- есть ли сетка за места ниже; у любой сетки — играются ли места ниже призовых (матч за 3-е — прежний `no_third_place_match`).
ALTER TABLE tournaments_tournament ADD COLUMN IF NOT EXISTS pool_count smallint NOT NULL DEFAULT 4;
ALTER TABLE tournaments_tournament ADD COLUMN IF NOT EXISTS pool_advance smallint NOT NULL DEFAULT 4;
ALTER TABLE tournaments_tournament ADD COLUMN IF NOT EXISTS final_format varchar(30) NOT NULL DEFAULT 'double_elimination';
ALTER TABLE tournaments_tournament ADD COLUMN IF NOT EXISTS lower_final boolean NOT NULL DEFAULT false;
ALTER TABLE tournaments_tournament ADD COLUMN IF NOT EXISTS play_places boolean NOT NULL DEFAULT true;
-- Подгруппа встречи; пусто — финал или обычная сетка. Номер встречи — номер листа, у каждой подгруппы свой с единицы.
ALTER TABLE tournaments_match ADD COLUMN IF NOT EXISTS pool smallint;
ALTER TABLE tournaments_match DROP CONSTRAINT IF EXISTS tournaments_match_tournament_id_round_numb_ba673967_uniq;
CREATE UNIQUE INDEX IF NOT EXISTS tournaments_match_place_uniq ON tournaments_match (tournament_id, coalesce(pool, 0), round_number, match_number);
