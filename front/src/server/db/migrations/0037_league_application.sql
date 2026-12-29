-- Заявка команды в ЕЛНТ, роли Лиги, состав на тур, передача команд ✳ 29.12.2026 (LEAGUE.md «Роли Лиги», «Заявка команды»;
-- Положение ЕЛНТ пп. 3.3, 3.5; документ «Роли и права доступа — ЕЛНТ»).

-- Команда не обязана принадлежать клубу: отвечает за неё владелец — представитель команды.
ALTER TABLE league_team ALTER COLUMN club_id DROP NOT NULL;
ALTER TABLE league_team
  ADD COLUMN IF NOT EXISTS owner_id uuid REFERENCES users_user(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS city varchar(120) NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS submitted_at timestamptz,
  -- Две проверки: взнос и состав. «Принята» — только при обеих.
  ADD COLUMN IF NOT EXISTS payment_status varchar(10) NOT NULL DEFAULT 'none' CHECK (payment_status IN ('none', 'review', 'confirmed', 'returned')),
  ADD COLUMN IF NOT EXISTS payment_amount numeric(12, 2),
  ADD COLUMN IF NOT EXISTS payment_reason varchar(500) NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS payment_by_id uuid REFERENCES users_user(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS payment_at timestamptz,
  ADD COLUMN IF NOT EXISTS receipt_file varchar(300) NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS receipt_at timestamptz,
  ADD COLUMN IF NOT EXISTS squad_ok boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS squad_by_id uuid REFERENCES users_user(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS squad_at timestamptz;
CREATE INDEX IF NOT EXISTS league_team_owner_idx ON league_team (owner_id);
UPDATE league_team SET squad_ok = true, squad_by_id = decided_by_id, squad_at = decided_at WHERE status = 'accepted';
UPDATE league_team SET submitted_at = created_at WHERE submitted_at IS NULL;

-- Взнос лиги за сезон: пусто — сумма не задана (чек всё равно нужен), 0 — лига без взноса.
ALTER TABLE league_leaguedivision ADD COLUMN IF NOT EXISTS fee numeric(12, 2) CHECK (fee >= 0);

-- Пределы состава (Положение пп. 3.3.4, 3.3.7).
ALTER TABLE league_leaguerules
  ADD COLUMN IF NOT EXISTS squad_min smallint NOT NULL DEFAULT 3,
  ADD COLUMN IF NOT EXISTS officials_max smallint NOT NULL DEFAULT 4,
  ADD COLUMN IF NOT EXISTS tour_min smallint NOT NULL DEFAULT 3,
  ADD COLUMN IF NOT EXISTS tour_max smallint NOT NULL DEFAULT 5;
UPDATE league_leaguerules SET squad_max = 10 WHERE squad_max = 8;

-- Официальные лица заявки: должность, а не право доступа; учётка им не нужна.
CREATE TABLE IF NOT EXISTS league_official (
  id uuid PRIMARY KEY,
  team_id uuid NOT NULL REFERENCES league_team(id) ON DELETE CASCADE,
  name varchar(150) NOT NULL,
  position varchar(16) NOT NULL CHECK (position IN ('club_head', 'head_coach', 'coach', 'coach_rep', 'doctor', 'masseur')),
  phone varchar(32) NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS league_official_team_idx ON league_official (team_id);

-- Игрок, которого в реестре не нашли: заводит команда, проверяет менеджер реестра.
CREATE TABLE IF NOT EXISTS league_player (
  user_id uuid PRIMARY KEY REFERENCES users_user(id) ON DELETE CASCADE,
  birth_date date NOT NULL,
  sex varchar(1) NOT NULL CHECK (sex IN ('m', 'f')),
  region varchar(120) NOT NULL,
  rank varchar(40) NOT NULL DEFAULT '',
  status varchar(10) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'rejected')),
  comment varchar(500) NOT NULL DEFAULT '',
  created_by_id uuid REFERENCES users_user(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  decided_by_id uuid REFERENCES users_user(id) ON DELETE SET NULL,
  decided_at timestamptz
);

-- Отметки игроков на тур.
CREATE TABLE IF NOT EXISTS league_toursquad (
  tour_id uuid NOT NULL REFERENCES league_leaguetour(id) ON DELETE CASCADE,
  team_id uuid NOT NULL REFERENCES league_team(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users_user(id) ON DELETE CASCADE,
  PRIMARY KEY (tour_id, team_id, user_id)
);
CREATE INDEX IF NOT EXISTS league_toursquad_team_idx ON league_toursquad (team_id);

-- Передача команды другой учётке — заявкой, решает администратор ЕЛНТ. Одна ждущая на команду.
CREATE TABLE IF NOT EXISTS league_transfer (
  id uuid PRIMARY KEY,
  team_id uuid NOT NULL REFERENCES league_team(id) ON DELETE CASCADE,
  from_id uuid REFERENCES users_user(id) ON DELETE SET NULL,
  to_id uuid NOT NULL REFERENCES users_user(id) ON DELETE CASCADE,
  status varchar(10) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'declined')),
  comment varchar(500) NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  decided_by_id uuid REFERENCES users_user(id) ON DELETE SET NULL,
  decided_at timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS league_transfer_pending_uniq ON league_transfer (team_id) WHERE status = 'pending';
