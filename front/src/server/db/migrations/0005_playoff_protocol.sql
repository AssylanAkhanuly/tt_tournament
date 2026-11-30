-- Плей-офф по итогам групп и итоговый протокол ✳ (30.11.2026; ENGINE.md «Плей-офф по итогам групп»,
-- RATING.md §5 «Итоговый протокол», TZ.md §4.3, §4.8).
--
-- 1. Матч сетки получает то же, что матч группы в расписании: судью стола, время, партии и кто внёс
--    результат. Плей-офф заводится из карты, когда сыграны все группы, и судей на него сажают так же,
--    как на группы: ровная нагрузка, никто не судит, когда играет сам.
-- 2. Итоговый протокол: главный судья закрывает его, когда турнир сыгран; сутки после закрытия
--    результат ещё исправляют, потом турнир завершается и пересчитывается рейтинг.
-- 3. Правка счёта пишется в журнал с основанием.

ALTER TABLE tournaments_match
  ADD COLUMN IF NOT EXISTS referee_id uuid REFERENCES users_user(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS scheduled_at timestamptz,
  ADD COLUMN IF NOT EXISTS games jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS result_at timestamptz,
  ADD COLUMN IF NOT EXISTS result_by_id uuid REFERENCES users_user(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS tournaments_match_referee_idx ON tournaments_match (referee_id);

ALTER TABLE tournaments_tournament
  ADD COLUMN IF NOT EXISTS protocol_closed_at timestamptz,
  ADD COLUMN IF NOT EXISTS protocol_closed_by_id uuid REFERENCES users_user(id) ON DELETE SET NULL;

ALTER TABLE tournaments_scorelog
  ADD COLUMN IF NOT EXISTS reason varchar(300) NOT NULL DEFAULT '';
