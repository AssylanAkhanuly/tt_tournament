import { ported } from '@/server/http/forward';
import { joinTokenPostRoute, joinTokenRoute } from '@/server/tournaments/roster';

export const dynamic = 'force-dynamic';
export const GET = ported(joinTokenRoute);
export const POST = ported(joinTokenPostRoute);
