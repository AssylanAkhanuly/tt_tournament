import { ported } from '@/server/http/forward';
import { matchesRoute } from '@/server/tournaments/live';

export const dynamic = 'force-dynamic';
export const GET = ported(matchesRoute);
