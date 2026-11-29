import { listRoute } from '@/server/scoreboard/routes';

// Табло — на сервере Next ✳ (29.11.2026, MIGRATION.md); без базы ручка отдаёт запрос Django.
export const dynamic = 'force-dynamic';
export const GET = listRoute;
