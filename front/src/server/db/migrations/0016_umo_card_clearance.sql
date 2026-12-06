-- Допуск и ограничение нагрузки — в карте состояния осмотра ✳ (04.12.2026, решение владельца продукта).
--
-- Вкладку «Записи» у медкарты сняли, и допуск с ограничениями врач вносит в карту осмотра: «Допуск до»,
-- «Ограничение нагрузки» и его срок. Допуск в профиле и ограничения у тренеров читают и прежние записи
-- (`national_medicalrecord`), и последнюю карту — свежее по дате побеждает (NATIONAL.md «Карта состояния»).

ALTER TABLE national_umocard ADD COLUMN IF NOT EXISTS clearance_until date;
ALTER TABLE national_umocard ADD COLUMN IF NOT EXISTS load_limit varchar(200) NOT NULL DEFAULT '';
ALTER TABLE national_umocard ADD COLUMN IF NOT EXISTS limit_until date;
