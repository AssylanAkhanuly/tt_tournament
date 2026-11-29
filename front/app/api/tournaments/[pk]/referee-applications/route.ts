import { ported } from '@/server/http/forward';
import { refereeApplicationsRoute } from '@/server/tournaments/roster';

export const dynamic = 'force-dynamic';
export const GET = ported(refereeApplicationsRoute);
