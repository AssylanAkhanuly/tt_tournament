-- Аттестация судей ✳ (08.12.2026; QUESTIONS 15.3, flows/00j Э0.14, flows/05 Э5.13, REFEREES.md «Аттестация»).
--
-- Онлайн-тест в системе: вопросы с четырьмя вариантами, один верный; тест собирается из базы по квотам тем
-- (число вопросов — сумма квот). Сдал — допуск на срок со дня сдачи; просроченный допуск закрывает заявку на
-- судейство. Числа — настройка (одна строка `attestation_settings`), значения по умолчанию — QUESTIONS 15.3 и
-- flows/00j Э0.14. Базу вопросов ведёт и попытки добавляет администратор федерации (решение 08.12.2026).
--
-- Попытка: `in_progress` → `passed` | `failed`; не завершённая к сроку или брошенная (обрыв связи, перезагрузка) —
-- `lost`, это тоже непрохождение (решение 08.12.2026). Вопросы попытки и проходной балл сохраняются в ней самой:
-- правка базы и настроек потом не меняет уже сданное.

CREATE TABLE IF NOT EXISTS attestation_settings (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  validity_months smallint NOT NULL DEFAULT 12 CHECK (validity_months BETWEEN 1 AND 60),
  pass_score smallint NOT NULL DEFAULT 17 CHECK (pass_score >= 1),
  attempts smallint NOT NULL DEFAULT 2 CHECK (attempts BETWEEN 1 AND 10),
  minutes smallint NOT NULL DEFAULT 40 CHECK (minutes BETWEEN 5 AND 240),
  remind_days smallint NOT NULL DEFAULT 30 CHECK (remind_days BETWEEN 1 AND 180),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by_id uuid REFERENCES users_user(id) ON DELETE SET NULL
);
INSERT INTO attestation_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS attestation_topic (
  id uuid PRIMARY KEY,
  title varchar(200) NOT NULL,
  quota smallint NOT NULL DEFAULT 0 CHECK (quota >= 0),
  sort smallint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS attestation_question (
  id uuid PRIMARY KEY,
  topic_id uuid NOT NULL REFERENCES attestation_topic(id) ON DELETE CASCADE,
  text varchar(2000) NOT NULL,
  -- Ровно четыре варианта ответа строками.
  options jsonb NOT NULL CHECK (jsonb_typeof(options) = 'array' AND jsonb_array_length(options) = 4),
  correct smallint NOT NULL CHECK (correct BETWEEN 0 AND 3),
  explanation varchar(2000) NOT NULL DEFAULT '',
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by_id uuid REFERENCES users_user(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS attestation_question_topic_idx ON attestation_question (topic_id);

CREATE TABLE IF NOT EXISTS attestation_attempt (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users_user(id) ON DELETE CASCADE,
  status varchar(12) NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'passed', 'failed', 'lost')),
  started_at timestamptz NOT NULL DEFAULT now(),
  deadline timestamptz NOT NULL,
  finished_at timestamptz,
  question_ids jsonb NOT NULL,
  answers jsonb NOT NULL DEFAULT '{}'::jsonb,
  score smallint,
  total smallint NOT NULL,
  pass_score smallint NOT NULL,
  CHECK ((status = 'in_progress') = (finished_at IS NULL))
);
CREATE INDEX IF NOT EXISTS attestation_attempt_user_idx ON attestation_attempt (user_id, started_at DESC);
-- Идущая попытка у судьи одна.
CREATE UNIQUE INDEX IF NOT EXISTS attestation_attempt_open_idx ON attestation_attempt (user_id) WHERE status = 'in_progress';

CREATE TABLE IF NOT EXISTS attestation_grant (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users_user(id) ON DELETE CASCADE,
  granted_by_id uuid REFERENCES users_user(id) ON DELETE SET NULL,
  note varchar(300) NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS attestation_grant_user_idx ON attestation_grant (user_id, created_at DESC);
