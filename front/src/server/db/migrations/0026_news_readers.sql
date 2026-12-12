-- Читатели новости (12.12.2026, просьба владельца продукта; SITE.md «Новости»): сколько браузеров открыли страницу.
-- Считает страница новости (POST /api/site/news/readers/) один раз на браузер; кто читал — не хранится.

alter table site_news add column readers integer not null default 0;
