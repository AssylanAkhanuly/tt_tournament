-- Контент сайта федерации ✳ (03.12.2026, «ТЗ новый сайт» §4, §9; SITE.md). Решение владельца продукта
-- 30.11.2026: контент сайта — своими таблицами внутри платформы, без внешней CMS. Новости уже есть
-- (0006, `site_news`); здесь — остальное: баннер, руководство, документы, галерея, видео, партнёры,
-- события календаря вне платформы, категория турнира для сайта, настройки (контакты, соцсети) и обращения.
-- Всё ведёт администратор федерации (ROLES.md §1). Гостю видно только опубликованное (`is_published`).
-- `source` / `source_id` — откуда перенесено (`ttfrk` — старый сайт ttfrk.kz, id его базы): повторный перенос
-- обновляет, а не дублирует (как у новостей).

-- Главный баннер (ТЗ сайта: «администратор сам меняет баннер, изображение, заголовок, описание и ссылку»).
-- Опубликованных несколько — на главной они листаются по `position`.
CREATE TABLE IF NOT EXISTS site_banner (
  id uuid PRIMARY KEY,
  title varchar(300) NOT NULL,
  description varchar(1000) NOT NULL DEFAULT '',
  image varchar(500) NOT NULL DEFAULT '',
  link_url varchar(500) NOT NULL DEFAULT '',
  link_label varchar(100) NOT NULL DEFAULT '',
  position integer NOT NULL DEFAULT 0,
  is_published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Руководство федерации (ТЗ сайта: фото, имя и фамилия, должность, краткая биография).
-- `first_name` — имя и отчество одной строкой: так их пишет старый сайт («Касымбек / Женис Махмудович»).
CREATE TABLE IF NOT EXISTS site_leader (
  id uuid PRIMARY KEY,
  last_name varchar(100) NOT NULL,
  first_name varchar(150) NOT NULL DEFAULT '',
  position varchar(200) NOT NULL DEFAULT '',
  bio text NOT NULL DEFAULT '',
  photo varchar(500) NOT NULL DEFAULT '',
  sort integer NOT NULL DEFAULT 0,
  is_published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Документ (ТЗ сайта «Документы»: категория, год, дата, файл PDF/DOC/DOCX/XLS/XLSX, замена с историей).
CREATE TABLE IF NOT EXISTS site_document (
  id uuid PRIMARY KEY,
  title varchar(500) NOT NULL,
  category varchar(24) NOT NULL DEFAULT 'other',
  year integer,
  published_on date NOT NULL,
  file varchar(500) NOT NULL DEFAULT '',
  file_name varchar(255) NOT NULL DEFAULT '',
  file_size integer NOT NULL DEFAULT 0,
  is_published boolean NOT NULL DEFAULT false,
  source varchar(16) NOT NULL DEFAULT '',
  source_id integer,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT site_document_category_check CHECK (category IN ('charter', 'regulations', 'competition_rules',
    'protocols', 'orders', 'reports', 'antidoping', 'accreditation', 'methodical', 'other'))
);
CREATE UNIQUE INDEX IF NOT EXISTS site_document_source_idx ON site_document (source, source_id) WHERE source <> '';
-- Прежние файлы документа: замена не стирает старый файл, а кладёт его сюда.
CREATE TABLE IF NOT EXISTS site_document_version (
  id uuid PRIMARY KEY,
  document_id uuid NOT NULL REFERENCES site_document(id) ON DELETE CASCADE,
  file varchar(500) NOT NULL,
  file_name varchar(255) NOT NULL DEFAULT '',
  file_size integer NOT NULL DEFAULT 0,
  replaced_at timestamptz NOT NULL DEFAULT now(),
  replaced_by_id uuid REFERENCES users_user(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS site_document_version_doc_idx ON site_document_version (document_id, replaced_at DESC);

-- Галерея: альбом мероприятия и его фото (ТЗ сайта «Галерея»; «скачивание при наличии разрешения» —
-- `downloadable`). Альбом может быть привязан к турниру платформы — тогда фото видны и на его странице.
CREATE TABLE IF NOT EXISTS site_album (
  id uuid PRIMARY KEY,
  slug varchar(255) NOT NULL,
  title varchar(500) NOT NULL,
  description text NOT NULL DEFAULT '',
  event_on date NOT NULL,
  cover varchar(500) NOT NULL DEFAULT '',
  tournament_id uuid REFERENCES tournaments_tournament(id) ON DELETE SET NULL,
  is_published boolean NOT NULL DEFAULT false,
  source varchar(16) NOT NULL DEFAULT '',
  source_id integer,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT site_album_slug_key UNIQUE (slug)
);
CREATE UNIQUE INDEX IF NOT EXISTS site_album_source_idx ON site_album (source, source_id) WHERE source <> '';
CREATE TABLE IF NOT EXISTS site_photo (
  id uuid PRIMARY KEY,
  album_id uuid NOT NULL REFERENCES site_album(id) ON DELETE CASCADE,
  image varchar(500) NOT NULL,
  caption varchar(500) NOT NULL DEFAULT '',
  downloadable boolean NOT NULL DEFAULT false,
  sort integer NOT NULL DEFAULT 0,
  source_id integer,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS site_photo_album_idx ON site_photo (album_id, sort);

-- Видео с YouTube и трансляции (ТЗ сайта: «видео трансляции с официального youtube канала», «ссылки на
-- трансляции» в карточке соревнования). `youtube_id` — id ролика, не ссылка.
CREATE TABLE IF NOT EXISTS site_video (
  id uuid PRIMARY KEY,
  title varchar(500) NOT NULL,
  youtube_id varchar(32) NOT NULL,
  published_on date NOT NULL,
  is_live boolean NOT NULL DEFAULT false,
  tournament_id uuid REFERENCES tournaments_tournament(id) ON DELETE SET NULL,
  is_published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Партнёр (ТЗ сайта «Партнёры»: категория, логотип, название, описание, ссылка). Пять категорий ТЗ и шестая —
-- «Сотрудничество» (министерство, ITTF, ATTU, НОК) — она есть на старом сайте; значение наше.
CREATE TABLE IF NOT EXISTS site_partner (
  id uuid PRIMARY KEY,
  name varchar(200) NOT NULL,
  category varchar(16) NOT NULL DEFAULT 'official',
  logo varchar(500) NOT NULL DEFAULT '',
  description varchar(1000) NOT NULL DEFAULT '',
  url varchar(500) NOT NULL DEFAULT '',
  sort integer NOT NULL DEFAULT 0,
  is_published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT site_partner_category_check CHECK (category IN ('general', 'official', 'sponsor', 'media',
    'organizational', 'cooperation'))
);

-- Категории соревнований сайта (ТЗ сайта: Чемпионат Казахстана, Кубок Казахстана, TOP-12, молодёжные,
-- международные, учебно-тренировочные сборы). У турнира платформы своего такого поля нет (TZ.md §4.1 — три
-- вида), поэтому категория для сайта — отдельной строкой, а события, которые платформа не проводит
-- (международные старты, сборы), — своей таблицей.
CREATE TABLE IF NOT EXISTS site_tournament_category (
  tournament_id uuid PRIMARY KEY REFERENCES tournaments_tournament(id) ON DELETE CASCADE,
  category varchar(16) NOT NULL,
  CONSTRAINT site_tournament_category_check CHECK (category IN ('championship', 'cup', 'top12', 'youth',
    'international', 'camp', 'other'))
);
CREATE TABLE IF NOT EXISTS site_event (
  id uuid PRIMARY KEY,
  title varchar(500) NOT NULL,
  starts_on date NOT NULL,
  ends_on date,
  place varchar(200) NOT NULL DEFAULT '',
  region varchar(100) NOT NULL DEFAULT '',
  category varchar(16) NOT NULL DEFAULT 'international',
  url varchar(500) NOT NULL DEFAULT '',
  description text NOT NULL DEFAULT '',
  is_published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT site_event_category_check CHECK (category IN ('championship', 'cup', 'top12', 'youth',
    'international', 'camp', 'other'))
);
CREATE INDEX IF NOT EXISTS site_event_starts_idx ON site_event (is_published, starts_on);

-- Настройки сайта ключ → значение: `contacts` (адрес, телефоны, почта, точка на карте), `social`
-- (Facebook, Instagram, YouTube…), `youtube` (канал). Значение — JSON, форма — в коде (`server/site`).
CREATE TABLE IF NOT EXISTS site_setting (
  key varchar(64) PRIMARY KEY,
  value jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Обращение с формы обратной связи (ТЗ сайта «Контакты»: «форма обратной связи»; §12 — «защита форм от спама»).
CREATE TABLE IF NOT EXISTS site_feedback (
  id uuid PRIMARY KEY,
  name varchar(150) NOT NULL,
  email varchar(254) NOT NULL DEFAULT '',
  phone varchar(32) NOT NULL DEFAULT '',
  message text NOT NULL,
  ip varchar(64) NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  handled_at timestamptz,
  handled_by_id uuid REFERENCES users_user(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS site_feedback_created_idx ON site_feedback (created_at DESC);
