import { createRoute, listRoute } from '@/server/site/commentRoutes';

// Комментарии к материалам сайта — администратор федерации ✳ (12.12.2026, SITE.md «Комментарии»).
export const dynamic = 'force-dynamic';
export const GET = listRoute;
export const POST = createRoute;
