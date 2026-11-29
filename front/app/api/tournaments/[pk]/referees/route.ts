import { ported } from '@/server/http/forward';
import { refereeAddRoute, refereesRoute } from '@/server/tournaments/roster';

export const dynamic = 'force-dynamic';
export const GET = ported(refereesRoute);
export const POST = ported(refereeAddRoute);
