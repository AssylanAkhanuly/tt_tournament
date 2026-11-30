-- Публикация турнира и её версии ✳ (30.11.2026, решение владельца продукта: «турнир после заведения
-- публикуется, у каждой публикации видны изменения»; TZ.md §4.3 «Черновик» и «Публикация сведений»).
-- Строка — одна публикация: номер по порядку внутри турнира и снимок «Сведений» на момент публикации.
-- Турнир без строк — черновик: его видят только организаторы и судьи. Остальные видят последний снимок,
-- а не живые поля: правка после публикации ждёт следующей публикации.
CREATE TABLE IF NOT EXISTS tournaments_publication (
  id uuid PRIMARY KEY,
  tournament_id uuid NOT NULL REFERENCES tournaments_tournament(id) ON DELETE CASCADE,
  number integer NOT NULL,
  data jsonb NOT NULL,
  note varchar(500) NOT NULL DEFAULT '',
  published_by_id uuid REFERENCES users_user(id) ON DELETE SET NULL,
  published_at timestamptz NOT NULL,
  CONSTRAINT tournaments_publication_number_uniq UNIQUE (tournament_id, number)
);
CREATE INDEX IF NOT EXISTS tournaments_publication_tournament_idx ON tournaments_publication (tournament_id);

-- Турниры, заведённые до 30.11.2026, уже были видны всем — считаем их опубликованными (версия 1, без автора).
-- Снимок собирается так же, как `snapshotOf` в src/server/tournaments/publication.ts: ключи — имена полей
-- ответа, время начала — ISO в UTC с миллисекундами, числа с запятой — строкой ("1.50").
INSERT INTO tournaments_publication (id, tournament_id, number, data, note, published_by_id, published_at)
SELECT gen_random_uuid(), t.id, 1, jsonb_build_object(
    'name', t.name,
    'description', t.description,
    'starts_at', CASE WHEN t.starts_at IS NULL THEN NULL
      ELSE to_char(t.starts_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') END,
    'ends_at', to_char(t.ends_at, 'YYYY-MM-DD'),
    'region', t.region,
    'city', t.city,
    'venue', t.venue,
    'format', t.format,
    'group_size', t.group_size,
    'games_to_win', t.games_to_win,
    'level', t.level,
    'is_rating', t.is_rating,
    'template_id', t.template_id,
    'category', t.category,
    'sex', t.sex,
    'age_min', t.age_min,
    'age_max', t.age_max,
    'rating_min', t.rating_min::text,
    'rating_max', t.rating_max::text,
    'applicant_kinds', t.applicant_kinds,
    'participant_limit', t.participant_limit,
    'region_quota', t.region_quota
  ), '', NULL, t.created_at
FROM tournaments_tournament t
WHERE NOT EXISTS (SELECT 1 FROM tournaments_publication p WHERE p.tournament_id = t.id);
