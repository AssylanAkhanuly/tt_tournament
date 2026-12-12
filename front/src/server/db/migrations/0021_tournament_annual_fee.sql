-- Флаг «годовой взнос» у турнира ✳ (08.12.2026; TZ.md §9.2 «Требование включается флагом турнира», FEES.md).
-- Неоплаченный обязательный годовой взнос блокирует заявку только там, где флаг включён. Вид соревнования засевает
-- флаг в турнир при заведении, как квоту и предел: «Главный республиканский старт» — официальный, со взносом
-- (TZ §9.2: «нужен прежде всего на официальных турнирах»); турниры, заведённые раньше, остаются без требования.

alter table tournaments_tournament add column annual_fee_required boolean not null default false;
alter table tournaments_tournamenttemplate add column annual_fee_required boolean not null default false;
update tournaments_tournamenttemplate set annual_fee_required = true where code = 'main_start';
