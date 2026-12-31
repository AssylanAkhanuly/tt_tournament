import { coachRoutes } from '@/server/site/federationRoutes';

// Сайт: тренеры ✳ (31.12.2026, SITE.md «Тренеры»).
export const dynamic = 'force-dynamic';
export const GET = coachRoutes.list;
export const POST = coachRoutes.create;
