-- Документы к заявке ✳ (09.12.2026; TZ.md «флаги турнира» — «документы к заявке — нужны или нет», flows/12 Э12.3
-- «Приложить документы», карта ролей r12 k3; ADMISSION.md «Документы к заявке»).
--
-- Флаг турнира `documents_required` — условие допуска: правится вместе с квотой и пределом, публикуется, после первой
-- заявки не меняется. Документ — **у каждого спортсмена заявки** (решение владельца продукта 09.12.2026: «к каждому
-- игроку, а не пачкой»): турнир, кто приложил (заявитель) и за кого (спортсмен). Какие документы нужны, федерация не
-- назвала — файлы свободные, с названием (QUESTIONS 25.1).

alter table tournaments_tournament add column documents_required boolean not null default false;

create table tournaments_applicationdocument (
  id uuid primary key,
  tournament_id uuid not null references tournaments_tournament (id) on delete cascade,
  applicant_id uuid not null references users_user (id) on delete cascade,
  athlete_id uuid not null references users_user (id) on delete cascade,
  name varchar(300) not null,
  file varchar(300) not null,
  created_at timestamptz not null default now()
);
create index tournaments_applicationdocument_idx on tournaments_applicationdocument (tournament_id, applicant_id);
create index tournaments_applicationdocument_athlete_idx on tournaments_applicationdocument (tournament_id, athlete_id);
