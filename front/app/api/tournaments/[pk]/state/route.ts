import { ported } from '@/server/http/forward';
import { stateRoute } from '@/server/tournaments/live';

export const dynamic = 'force-dynamic';
export const GET = ported(stateRoute);
