-- Новый логотип Qazsport (просьба федерации 28.12.2026, docs/refs/zamechaniya-sayt-2026-12-28.md). Файл лежит в сборке
-- (`public/landing/partners`). Меняется только прежний логотип со старого сайта: загруженный администратором остаётся.
update site_partner set logo = '/landing/partners/qazsport.png', updated_at = now()
where lower(name) = 'qazsport' and logo ~ '(^|/)qazsport[^/]*\.png$' and logo not like '/landing/%';
