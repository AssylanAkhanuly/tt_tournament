import { ported } from '@/server/http/forward';
import { groupScoreRoute } from '@/server/tournaments/play';

export const dynamic = 'force-dynamic';
export const POST = ported(groupScoreRoute);
