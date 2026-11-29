import { removeRoute, restoreRoute } from '@/server/rating/routes';

export const dynamic = 'force-dynamic';
export const POST = removeRoute;
export const DELETE = restoreRoute;
