-- Вызов пары на стол ✳ (09.12.2026; flows/06 Э6.5–Э6.6 «Вызвать пару на стол», «Вызвать пару «без судьи»», решение
-- совещания 04.11.2026). Главный судья (или тот, у кого полномочия, или главный секретарь — flows/07) вызывает пару:
-- игроки и судья стола получают уведомление «вы вызваны на стол N». С пометкой «без судьи» итоговый счёт вносит любой
-- из двух игроков, согласия соперника не нужно; не согласен — спорит через главного судью («Исправить счёт»).
-- Режим выбирается при вызове, а не свойством турнира или стола (flows/06).

alter table tournaments_groupmatch add column called_at timestamptz;
alter table tournaments_groupmatch add column called_by_id uuid references users_user (id) on delete set null;
alter table tournaments_groupmatch add column no_referee boolean not null default false;

alter table tournaments_match add column called_at timestamptz;
alter table tournaments_match add column called_by_id uuid references users_user (id) on delete set null;
alter table tournaments_match add column no_referee boolean not null default false;
