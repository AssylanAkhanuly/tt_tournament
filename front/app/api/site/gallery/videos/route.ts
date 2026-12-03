import { videoCreateRoute, videoListRoute } from '@/server/site/galleryRoutes';

export const dynamic = 'force-dynamic';
export const GET = videoListRoute;
export const POST = videoCreateRoute;
