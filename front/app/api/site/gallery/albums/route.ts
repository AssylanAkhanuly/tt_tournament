import { albumCreateRoute, albumListRoute } from '@/server/site/galleryRoutes';

// Галерея сайта — администратор федерации ✳ (03.12.2026, SITE.md «Документы и галерея»).
export const dynamic = 'force-dynamic';
export const GET = albumListRoute;
export const POST = albumCreateRoute;
