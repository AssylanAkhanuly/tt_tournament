-- Настройки судей турнира ✳ (07.12.2026, решение владельца продукта).
--
-- «Без судей стола» (`no_table_referees`): турнир играется без судей на столах — расписание не назначает судью стола,
-- счёт вносит главный судья или главный секретарь (ТЗ §4.7 «матч без судьи» — для всего турнира). Приём заявок судей
-- разделён: прежний (`referee_recruitment_*`) — судьи стола; остальные должности — каждая своим переключателем
-- (`brigade_recruitment_positions` — какие должности принимают заявки) с общим сроком (`brigade_recruitment_until`).

ALTER TABLE tournaments_tournament ADD COLUMN IF NOT EXISTS no_table_referees boolean NOT NULL DEFAULT false;
ALTER TABLE tournaments_tournament ADD COLUMN IF NOT EXISTS brigade_recruitment_positions jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE tournaments_tournament ADD COLUMN IF NOT EXISTS brigade_recruitment_until date;
