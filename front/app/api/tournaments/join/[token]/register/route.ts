import { ported } from '@/server/http/forward';
import { registerJoinRoute } from '@/server/tournaments/roster';

export const dynamic = 'force-dynamic';
export const POST = ported(registerJoinRoute);
