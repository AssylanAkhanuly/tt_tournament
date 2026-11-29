import { myApplicationDeleteRoute, myApplicationPostRoute, myApplicationRoute } from '@/server/tournaments/roster';

export const dynamic = 'force-dynamic';
export const GET = myApplicationRoute;
export const POST = myApplicationPostRoute;
export const DELETE = myApplicationDeleteRoute;
