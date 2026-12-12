-- Картинки в вопросах аттестации ✳ (08.12.2026, просьба владельца продукта; REFEREES.md «Аттестация»).
--
-- К вопросу — одна картинка (`image`), к вариантам — по картинке на вариант (`option_images`, четыре имени по номеру
-- варианта, пустая строка — без картинки). Храним имя файла в хранилище (`attestation/<имя>`, как `FileField`), наружу
-- файл отдаётся по `/media/<имя>`. Есть картинка хоть у одного варианта — судья видит варианты плитками.

alter table attestation_question add column image varchar(300) not null default '';
alter table attestation_question add column option_images jsonb not null default '[]'::jsonb;
