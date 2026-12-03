import { photoDeleteRoute, photoUpdateRoute } from '@/server/site/galleryRoutes';

export const dynamic = 'force-dynamic';
export const PATCH = photoUpdateRoute;
export const DELETE = photoDeleteRoute;
