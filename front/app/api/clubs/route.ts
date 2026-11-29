import { createRoute, listRoute } from '@/server/clubs/routes';

export const dynamic = 'force-dynamic';
export const GET = listRoute;
export const POST = createRoute;
