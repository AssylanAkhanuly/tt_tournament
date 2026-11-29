import { ported } from '@/server/http/forward';
import { refereeCardRoute, refereePatchRoute, refereeRemoveRoute } from '@/server/tournaments/roster';

export const dynamic = 'force-dynamic';
export const GET = ported(refereeCardRoute);
export const PATCH = ported(refereePatchRoute);
export const DELETE = ported(refereeRemoveRoute);
