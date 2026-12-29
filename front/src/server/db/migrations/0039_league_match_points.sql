-- Счёт встречи ЕЛНТ по ходу ✳ 30.12.2026 (LEAGUE.md «Счёт со стола»): партии каждой личной встречи, [[[11, 7], …], …].
ALTER TABLE league_teammatch ADD COLUMN IF NOT EXISTS points jsonb NOT NULL DEFAULT '[]'::jsonb;
