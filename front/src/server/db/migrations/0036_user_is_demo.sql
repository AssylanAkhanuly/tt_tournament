-- Проверочные учётки ✳ 28.12.2026 (просьба владельца продукта: «демо-учёток не показывать совсем»): войти под такой можно, а в списках
-- людей — сборная, рейтинги, реестр судей — её нет. Отмечает команда `npm run manage -- demo_account <почта>`.
alter table users_user add column if not exists is_demo boolean not null default false;
