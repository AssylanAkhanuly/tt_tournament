-- Карта состояния УМО (UMO6) врача сборной ✳ (04.12.2026, NATIONAL.md «Карта состояния»).
--
-- Одна на осмотр УМО: врач вводит итог осмотра сам — по девяти блокам балл 0…1, состояние и заметку (`blocks`),
-- подробности опоры и движения (`support`), три строки «Коротко» и план мероприятий (`plan`). Общий показатель и
-- потери считает сервер при чтении, в базе их нет. Удаление осмотра удаляет и карту.

CREATE TABLE IF NOT EXISTS national_umocard (
  exam_id uuid PRIMARY KEY REFERENCES national_umoexam(id) ON DELETE CASCADE,
  blocks jsonb NOT NULL DEFAULT '{}'::jsonb,
  support jsonb NOT NULL DEFAULT '{}'::jsonb,
  main text NOT NULL DEFAULT '',
  watch text NOT NULL DEFAULT '',
  actions text NOT NULL DEFAULT '',
  plan jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at timestamptz NOT NULL,
  updated_by_id uuid REFERENCES users_user(id) ON DELETE SET NULL
);
