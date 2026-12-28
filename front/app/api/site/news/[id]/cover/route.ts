import { coverDeleteRoute, coverGetRoute, coverPostRoute } from '@/server/site/newsRoutes';

export const dynamic = 'force-dynamic';
export const GET = coverGetRoute;
export const POST = coverPostRoute;
export const DELETE = coverDeleteRoute;
