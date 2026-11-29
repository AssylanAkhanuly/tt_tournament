import { refereeCardRoute, refereePatchRoute, refereeRemoveRoute } from '@/server/tournaments/roster';

export const dynamic = 'force-dynamic';
export const GET = refereeCardRoute;
export const PATCH = refereePatchRoute;
export const DELETE = refereeRemoveRoute;
