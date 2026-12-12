-- Комментарии к материалам сайта ✳ (12.12.2026, просьба владельца продукта: «добавить комментарии», образец —
-- редактор Inkwise; SITE.md «Комментарии»). Обсуждают администраторы федерации внутри кабинета: у новости и у
-- документа; гостю не видны. Ответ — комментарий с `parent_id`, один уровень. Материал удалили — комментарии удаляет
-- тот же код (связь не внешним ключом: таблиц материалов несколько); автора удалили — остаётся его имя.

create table site_comment (
  id uuid primary key,
  object_type varchar(16) not null,
  object_id uuid not null,
  parent_id uuid references site_comment (id) on delete cascade,
  author_id uuid references users_user (id) on delete set null,
  author_name varchar(200) not null default '',
  body text not null,
  created_at timestamptz not null default now(),
  constraint site_comment_type_check check (object_type in ('news', 'document'))
);
create index site_comment_object_idx on site_comment (object_type, object_id, created_at);
