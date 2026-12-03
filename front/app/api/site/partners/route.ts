import { partnerRoutes } from '@/server/site/federationRoutes';

// Сайт: partners — администратор федерации ✳ (03.12.2026, SITE.md «Руководство, партнёры, баннер…»).
export const dynamic = 'force-dynamic';
export const GET = partnerRoutes.list;
export const POST = partnerRoutes.create;
