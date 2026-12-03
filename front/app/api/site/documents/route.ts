import { createRoute, listRoute } from '@/server/site/documentRoutes';

// Документы сайта — администратор федерации ✳ (03.12.2026, SITE.md «Документы и галерея»).
export const dynamic = 'force-dynamic';
export const GET = listRoute;
export const POST = createRoute;
