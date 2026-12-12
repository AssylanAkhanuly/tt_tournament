-- Годовой взнос спортсмена ✳ (08.12.2026; роль 2 «Экономист / бухгалтер», ROLES.md §2, карта ролей, FEES.md).
--
-- Платёж один — годовой взнос спортсмена (решение владельца продукта 09.12.2026: «только годовой взнос игроков, других
-- видов платежа нет»; взнос клуба за лигу и штрафы сняты). `fee_kind` — строка на год: сумма вместе с документом-
-- основанием (название, номер, файл, с какой даты; «сумма без основания — платят по сумме, а потом гадают», flows/02
-- Э2.5). Нет суммы или основания — взнос года не задан и ничего не блокирует.
--
-- `fee_payment` — платёж спортсмена за год, одна строка на пару «год — спортсмен». Нет строки — «не оплачен».
-- Состояния: `review` — квитанция на проверке, `paid` — оплачен (по ссылке банка, по квитанции или отмечен
-- экономистом вручную), `unpaid` — отказ (причина — `reason`). Кто и почему менял — в журнале действий (`audit_entry`).

create table fee_kind (
  id uuid primary key,
  year smallint not null unique,
  amount numeric(12, 2) not null default 0 check (amount >= 0),
  basis_title varchar(300) not null default '',
  basis_number varchar(100) not null default '',
  basis_file varchar(300) not null default '',
  valid_from date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table fee_payment (
  id uuid primary key,
  kind_id uuid not null references fee_kind (id) on delete cascade,
  payer_user_id uuid not null references users_user (id) on delete cascade,
  status varchar(8) not null check (status in ('unpaid', 'review', 'paid')),
  method varchar(8) not null default '' check (method in ('', 'bank', 'receipt', 'manual')),
  amount numeric(12, 2) not null,
  paid_on date,
  receipt_file varchar(300) not null default '',
  receipt_uploaded_at timestamptz,
  note varchar(500) not null default '',
  reason varchar(500) not null default '',
  decided_by_id uuid references users_user (id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (kind_id, payer_user_id)
);
create index fee_payment_status_idx on fee_payment (status);
