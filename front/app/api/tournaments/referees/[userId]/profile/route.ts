import { ported } from '@/server/http/forward';
import { refereeProfileRoute } from '@/server/tournaments/roster';

export const dynamic = 'force-dynamic';
export const GET = ported(refereeProfileRoute);
