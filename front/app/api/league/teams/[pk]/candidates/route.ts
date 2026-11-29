import { ported } from '@/server/http/forward';
import { teamCandidatesRoute } from '@/server/league/routes';

export const dynamic = 'force-dynamic';
export const GET = ported(teamCandidatesRoute);
