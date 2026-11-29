import { ported } from '@/server/http/forward';
import { joinSelfRoute } from '@/server/tournaments/roster';

export const dynamic = 'force-dynamic';
export const POST = ported(joinSelfRoute);
