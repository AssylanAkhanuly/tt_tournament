-- Категории документов — ровно список структуры сайта федерации от 19.12.2026 (docs/refs/struktura-sayta-2026-12-19.md,
-- «Документы»: устав, регламенты, положения о соревнованиях, протоколы, антидопинговые документы, документы по
-- аккредитации, методические материалы) и «Другое». «Приказы» и «Отчёты» были в ТЗ сайта 29.11.2026, в таблице их нет
-- (открытый вопрос 4 закрыт 25.12.2026, решение владельца продукта): такие документы переходят в «Другое» — название
-- и файл у них прежние, меняется только папка.

update site_document set category = 'other' where category in ('orders', 'reports');

alter table site_document drop constraint if exists site_document_category_check;
alter table site_document add constraint site_document_category_check
  check (category in ('charter', 'regulations', 'competition_rules', 'protocols', 'antidoping', 'accreditation', 'methodical', 'other'));
