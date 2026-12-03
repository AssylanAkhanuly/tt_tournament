import { albumDeleteRoute, albumDetailRoute, albumUpdateRoute } from '@/server/site/galleryRoutes';

export const dynamic = 'force-dynamic';
export const GET = albumDetailRoute;
export const PATCH = albumUpdateRoute;
export const DELETE = albumDeleteRoute;
