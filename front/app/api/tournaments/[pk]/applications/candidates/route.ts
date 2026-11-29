import { ported } from '@/server/http/forward';
import { applicationCandidatesRoute } from '@/server/tournaments/roster';

export const dynamic = 'force-dynamic';
export const GET = ported(applicationCandidatesRoute);
