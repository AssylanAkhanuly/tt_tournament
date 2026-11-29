-- Таблицы Django ✳ (30.11.2026, решение владельца продукта: админку ничем не заменять, Django удалён — MIGRATION.md,
-- шаги 8 и 9). Их никто не читает: служебные таблицы Django (миграции, типы, сессии, журнал админки) и его
-- группы и права — у приложения свои роли (`users_role`). Ссылаются они только друг на друга и на `users_user`,
-- поэтому удаляются без последствий для данных приложения. Копия прода до удаления — база Railway и снимок
-- `pg_dump` от 29.11.2026.
DROP TABLE IF EXISTS django_admin_log;
DROP TABLE IF EXISTS users_user_groups;
DROP TABLE IF EXISTS users_user_user_permissions;
DROP TABLE IF EXISTS auth_group_permissions;
DROP TABLE IF EXISTS auth_group;
DROP TABLE IF EXISTS auth_permission;
DROP TABLE IF EXISTS django_content_type;
DROP TABLE IF EXISTS django_session;
DROP TABLE IF EXISTS django_migrations;
