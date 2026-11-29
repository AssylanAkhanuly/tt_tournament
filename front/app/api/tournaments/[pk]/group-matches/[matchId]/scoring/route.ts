import { ported } from '@/server/http/forward';
import { scoringPostRoute, scoringRoute } from '@/server/tournaments/scoring';

export const dynamic = 'force-dynamic';
export const GET = ported(scoringRoute);
export const POST = ported(scoringPostRoute);
