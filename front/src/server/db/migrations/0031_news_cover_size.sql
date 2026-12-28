-- Размер обложки на странице новости (SITE.md «Новости»): во всю ширину листа, средняя или маленькая.
alter table site_news add column if not exists cover_size varchar(8) not null default 'full';
alter table site_news drop constraint if exists site_news_cover_size_check;
alter table site_news add constraint site_news_cover_size_check check (cover_size in ('full', 'medium', 'small'));
