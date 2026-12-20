-- Регистрация спортсмена с документом ✳ (20.12.2026, просьба владельца продукта; ACCESS.md «Регистрация спортсмена»).
--
-- Строка на спортсмена, который пришёл сам: что он о себе указал, файл документа (закрытое хранилище, имя файла) и
-- состояние. `pending` — на проверке у технического специалиста, `changes` — вернул с замечанием (`comment`), `confirmed`
-- — подтвердил. Нет строки — учётка заведена не этим путём (приглашение, команда, до 20.12.2026): подтверждать нечего.
-- ФИО и контакты — в учётке (`users_user`), здесь не повторяются. Кто и когда решал раньше — в журнале (`audit_entry`).

create table player_registration (
  user_id uuid primary key references users_user (id) on delete cascade,
  birth_date date not null,
  sex varchar(1) not null check (sex in ('m', 'f')),
  region varchar(120) not null,
  identity_file varchar(300) not null,
  status varchar(12) not null default 'pending' check (status in ('pending', 'changes', 'confirmed')),
  comment varchar(1000) not null default '',
  consent_at timestamptz not null,
  truth_confirmed_at timestamptz not null,
  submitted_at timestamptz not null,
  decided_at timestamptz,
  decided_by_id uuid references users_user (id) on delete set null,
  created_at timestamptz not null default now()
);
create index player_registration_status_idx on player_registration (status, submitted_at);
