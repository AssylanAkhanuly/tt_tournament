import { ported } from '@/server/http/forward';
import { scoreLogRoute } from '@/server/tournaments/live';

export const dynamic = 'force-dynamic';
export const GET = ported(scoreLogRoute);
