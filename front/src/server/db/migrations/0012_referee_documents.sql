-- Реестр судей и документы судьи на проверке ✳ (30.11.2026; REFEREES.md, flows/05 Э5.5, Э5.6, Э5.12,
-- flows/00j Э0.8, Э0.11; TZ.md §7.2).
--
-- Судья загружает документ в своём кабинете — удостоверение о категории (S2), семинар или курс (S3),
-- награду или работу в коллегии (S4); председатель ГСК принимает его с баллами или отклоняет с причиной.
-- Категория судьи отдельно не хранится: это категория последнего принятого удостоверения. Иначе
-- «какая категория» и «чем подтверждена» лежали бы в двух местах и разъехались бы на первой правке.
--
-- Состояния: `draft` (добавлен, не подан — у черновика своя «Подать», Э0.11) → `submitted` (на проверке)
-- → `accepted` (принят с баллами) | `rejected` (отклонён с причиной). Решённый документ не правится и не
-- удаляется: по нему потом идёт апелляция (Э5.7). Удалить можно только черновик.

CREATE TABLE IF NOT EXISTS referee_document (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users_user(id) ON DELETE CASCADE,
  kind varchar(24) NOT NULL,
  title varchar(300) NOT NULL,
  event_date date,
  -- Удостоверение: заявленная категория; после «Принять» — та, что проставил председатель.
  category varchar(24),
  -- Офлайн-семинар за пределами региона постоянного учёта — коэффициент 1,5 (Положение, к Таблице 3).
  outside_region boolean NOT NULL DEFAULT false,
  file varchar(300) NOT NULL,
  status varchar(12) NOT NULL DEFAULT 'draft',
  points numeric(5, 2),
  reason varchar(1000) NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  submitted_at timestamptz,
  decided_at timestamptz,
  decided_by_id uuid REFERENCES users_user(id) ON DELETE SET NULL,
  CONSTRAINT referee_document_kind_check CHECK (kind IN (
    'category', 'seminar_online', 'seminar_offline', 'speaker_regional', 'speaker_national',
    'award', 'gsk_member', 'region_chair')),
  CONSTRAINT referee_document_category_check CHECK (category IS NULL OR category IN (
    'sport', 'first', 'national', 'national_high', 'white_badge', 'blue_badge', 'international',
    'gold_badge', 'international_advanced')),
  CONSTRAINT referee_document_category_kind_check CHECK ((kind = 'category') = (category IS NOT NULL)),
  CONSTRAINT referee_document_status_check CHECK (status IN ('draft', 'submitted', 'accepted', 'rejected')),
  CONSTRAINT referee_document_decision_check CHECK (
    (status = 'accepted' AND points IS NOT NULL AND decided_at IS NOT NULL)
    OR (status = 'rejected' AND reason <> '' AND decided_at IS NOT NULL)
    OR status IN ('draft', 'submitted'))
);
CREATE INDEX IF NOT EXISTS referee_document_user_idx ON referee_document (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS referee_document_status_idx ON referee_document (status, submitted_at DESC);
