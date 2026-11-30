import { createRoute, listRoute } from '@/server/site/newsRoutes';

// Новости сайта — администратор федерации ✳ (30.11.2026, SITE.md «Новости»).
export const dynamic = 'force-dynamic';
export const GET = listRoute;
export const POST = createRoute;
