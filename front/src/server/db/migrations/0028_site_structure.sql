-- Сайт по структуре федерации от 19.12.2026 (docs/refs/struktura-sayta-2026-12-19.md; SITE.md «Структура сайта»).
--
-- 1. Видео в первом экране: у баннера — ссылка на ролик YouTube или файл .mp4. Пусто — баннер со снимком, как был.
-- 2. Деление «основная / пара / сурдо» у соревнований и у сборных («Категории соревнований (будет отдельно для
--    основной, пара и сурдо команд)», «2. Пара-национальная команда», «3. Сурдо-национальная команда»).
--    Значение по умолчанию — основная: всё, что заведено до деления, было основной командой.
-- 3. Опубликованные версии турниров получают поле деления: иначе каждый опубликованный турнир читался бы
--    «изменённым» — в снимке поля нет, а в турнире оно есть (`publication.ts`).

alter table site_banner add column video_url varchar(500) not null default '';

alter table tournaments_tournament add column division varchar(8) not null default 'main';
alter table tournaments_tournament add constraint tournaments_tournament_division_check check (division in ('main', 'para', 'deaf'));

alter table national_nationalteammember add column division varchar(8) not null default 'main';
alter table national_nationalteammember add constraint national_nationalteammember_division_check check (division in ('main', 'para', 'deaf'));

update tournaments_publication set data = data || '{"division": "main"}'::jsonb where not (data ? 'division');
