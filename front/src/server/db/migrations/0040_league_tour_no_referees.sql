-- «Без судей стола» у тура Лиги ✳ 30.12.2026 (LEAGUE.md «Судьи стола тура»): счёт вносит главный судья тура или администратор Лиги.
ALTER TABLE league_leaguetour ADD COLUMN IF NOT EXISTS no_table_referees boolean NOT NULL DEFAULT false;
