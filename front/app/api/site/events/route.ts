import { createRoute, listRoute } from '@/server/site/eventRoutes';

// События календаря сайта — администратор федерации ✳ (03.12.2026, SITE.md).
export const dynamic = 'force-dynamic';
export const GET = listRoute;
export const POST = createRoute;
