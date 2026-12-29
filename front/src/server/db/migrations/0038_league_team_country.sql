-- Страна команды ЕЛНТ ✳ 29.12.2026 (LEAGUE.md «Заявка команды»): в лиге играют и команды из-за рубежа.
ALTER TABLE league_team ADD COLUMN IF NOT EXISTS country varchar(60) NOT NULL DEFAULT 'Казахстан';
