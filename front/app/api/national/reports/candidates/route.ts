import { ported } from '@/server/http/forward';
import { reportCandidatesRoute } from '@/server/national/routes';

export const dynamic = 'force-dynamic';
export const GET = ported(reportCandidatesRoute);
