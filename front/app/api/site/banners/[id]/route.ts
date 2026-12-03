import { bannerRoutes } from '@/server/site/federationRoutes';

export const dynamic = 'force-dynamic';
export const GET = bannerRoutes.detail;
export const PATCH = bannerRoutes.update;
export const DELETE = bannerRoutes.remove;
