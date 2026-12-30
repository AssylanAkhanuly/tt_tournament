-- Жеребьёвка групп ✳ 30.12.2026 (ENGINE.md «Жеребьёвка групп»; Правила 2026, п. 4.7.2): какие места групп тянут жребием
-- (2 … размер группы; 0 — игроки без рейтинга), по сколько человек тянут вместе (0 — весь ряд) и сама жеребьёвка.
ALTER TABLE tournaments_tournament ADD COLUMN IF NOT EXISTS draw_places jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE tournaments_tournament ADD COLUMN IF NOT EXISTS draw_pot smallint NOT NULL DEFAULT 4;
ALTER TABLE tournaments_tournament ADD COLUMN IF NOT EXISTS group_draw jsonb;
