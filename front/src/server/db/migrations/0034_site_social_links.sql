-- YouTube и Telegram федерации в подвале и «Контактах» (просьба владельца продукта 28.12.2026). Заполняется только пустое:
-- ссылку, которую вписал администратор, миграция не трогает. Настройки ещё нет — её целиком кладёт import_old_site_federation.
update site_setting set
  value = value
    || case when coalesce(value->>'youtube', '') = '' then '{"youtube": "https://www.youtube.com/@tt_kaz/videos"}'::jsonb else '{}'::jsonb end
    || case when coalesce(value->>'telegram', '') = '' then '{"telegram": "https://t.me/ttfrk_online"}'::jsonb else '{}'::jsonb end,
  updated_at = now()
where key = 'social' and (coalesce(value->>'youtube', '') = '' or coalesce(value->>'telegram', '') = '');
