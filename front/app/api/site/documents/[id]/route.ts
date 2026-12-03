import { deleteRoute, detailRoute, updateRoute } from '@/server/site/documentRoutes';

export const dynamic = 'force-dynamic';
export const GET = detailRoute;
export const PATCH = updateRoute;
export const DELETE = deleteRoute;
