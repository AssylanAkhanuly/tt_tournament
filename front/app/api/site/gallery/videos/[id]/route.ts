import { videoDeleteRoute, videoUpdateRoute } from '@/server/site/galleryRoutes';

export const dynamic = 'force-dynamic';
export const PATCH = videoUpdateRoute;
export const DELETE = videoDeleteRoute;
