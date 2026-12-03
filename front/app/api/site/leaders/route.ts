import { leaderRoutes } from '@/server/site/federationRoutes';

// Сайт: leaders — администратор федерации ✳ (03.12.2026, SITE.md «Руководство, партнёры, баннер…»).
export const dynamic = 'force-dynamic';
export const GET = leaderRoutes.list;
export const POST = leaderRoutes.create;
