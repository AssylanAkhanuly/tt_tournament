import { deleteRoute, detailRoute, patchRoute } from '@/server/clubs/routes';

export const dynamic = 'force-dynamic';
export const GET = detailRoute;
export const PATCH = patchRoute;
export const DELETE = deleteRoute;
