-- Несколько разрядов в одном турнире ✳ 30.12.2026 (ENGINE.md «Несколько разрядов в одном турнире»): каждый разряд — своя строка
-- турнира (состав, сетка, итоги), `event_id` — главная строка, у неё самой пусто. Удалили главную — уходят все.
ALTER TABLE tournaments_tournament ADD COLUMN IF NOT EXISTS event_id uuid REFERENCES tournaments_tournament (id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS tournaments_tournament_event_idx ON tournaments_tournament (event_id);
