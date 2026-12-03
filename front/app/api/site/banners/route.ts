import { bannerRoutes } from '@/server/site/federationRoutes';

// Сайт: banners — администратор федерации ✳ (03.12.2026, SITE.md «Руководство, партнёры, баннер…»).
export const dynamic = 'force-dynamic';
export const GET = bannerRoutes.list;
export const POST = bannerRoutes.create;
