-- Новости сайта и отмена турнира ✳ (30.11.2026, решение владельца продукта: контент сайта — своими
-- таблицами внутри платформы, без внешней CMS; SITE.md «Новости», TZ.md §4.3 «Отменён»).

-- Новость сайта (flows/01 Э1.8, Э1.14; «ТЗ новый сайт» — «Новости», «Карточка новости»). Одна версия текста
-- (переключателя языков у материала нет — flows/01 Э1.14 ⚠), `lang` — на каком языке написана: новости
-- старого сайта бывают только на казахском. Текст хранится готовым HTML, уже очищенным сервером
-- (src/server/site/html.ts): страница новости показывает его как есть. Видна гостю только опубликованная
-- (`is_published`); черновик — только администратору федерации. `source` / `source_id` — откуда перенесена
-- (`ttfrk` — новости старого сайта ttfrk.kz, `news.id` его базы): повторный перенос обновляет, а не дублирует.
CREATE TABLE IF NOT EXISTS site_news (
  id uuid PRIMARY KEY,
  slug varchar(255) NOT NULL,
  title varchar(300) NOT NULL,
  lead varchar(1000) NOT NULL DEFAULT '',
  body text NOT NULL DEFAULT '',
  cover varchar(500) NOT NULL DEFAULT '',
  lang varchar(2) NOT NULL DEFAULT 'ru',
  published_on date NOT NULL,
  is_published boolean NOT NULL DEFAULT false,
  author_id uuid REFERENCES users_user(id) ON DELETE SET NULL,
  author_name varchar(150) NOT NULL DEFAULT '',
  source varchar(16) NOT NULL DEFAULT '',
  source_id integer,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT site_news_slug_key UNIQUE (slug),
  CONSTRAINT site_news_lang_check CHECK (lang IN ('ru', 'kz', 'en'))
);
CREATE UNIQUE INDEX IF NOT EXISTS site_news_source_idx ON site_news (source, source_id) WHERE source <> '';
CREATE INDEX IF NOT EXISTS site_news_feed_idx ON site_news (is_published, published_on DESC, created_at DESC);

-- Отмена турнира (TZ.md §4.3: «Отменён» — девятое состояние). Состояние — `status = 'cancelled'`, рядом —
-- когда и почему. Перенос своих полей не заводит: он меняет даты, причина — в журнале и в версии публикации.
ALTER TABLE tournaments_tournament ADD COLUMN IF NOT EXISTS cancelled_at timestamptz;
ALTER TABLE tournaments_tournament ADD COLUMN IF NOT EXISTS cancel_reason varchar(500) NOT NULL DEFAULT '';
