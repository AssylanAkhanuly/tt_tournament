-- Порядок документов сайта (SITE.md «Документы и галерея»): администратор переставляет их перетаскиванием. Начальный
-- порядок — тот, что был на сайте: по дате, новые первыми. Меньше — выше.
alter table site_document add column if not exists sort integer not null default 0;

update site_document d set sort = o.n
from (select id, (row_number() over (order by published_on desc, created_at desc, title))::int as n from site_document) o
where d.id = o.id;
