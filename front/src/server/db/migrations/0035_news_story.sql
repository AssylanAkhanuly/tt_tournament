-- Одна новость на нескольких языках (просьба владельца продукта 28.12.2026, SITE.md «Новости»): версии — строки с общим
-- `story_id`, на язык — не больше одной. Прежние новости — каждая сама по себе; перенесённые пары сводит команда
-- `npm run manage -- link_news_languages`.
alter table site_news add column if not exists story_id uuid;
update site_news set story_id = id where story_id is null;
alter table site_news alter column story_id set default gen_random_uuid();
alter table site_news alter column story_id set not null;
create unique index if not exists site_news_story_lang_idx on site_news (story_id, lang);
