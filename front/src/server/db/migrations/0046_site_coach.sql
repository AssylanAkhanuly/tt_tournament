-- Тренеры на сайте ✳ (31.12.2026, просьба федерации: «тренеров пока собираем»; SITE.md «Тренеры»): список, который ведёт
-- технический админ, — как «Руководство» (`site_leader`).
CREATE TABLE IF NOT EXISTS site_coach (
  id uuid PRIMARY KEY,
  last_name varchar(100) NOT NULL,
  first_name varchar(150) NOT NULL DEFAULT '',
  position varchar(200) NOT NULL DEFAULT '',
  photo varchar(500) NOT NULL DEFAULT '',
  sort integer NOT NULL DEFAULT 0,
  is_published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
