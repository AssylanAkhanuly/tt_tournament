import { ported } from '@/server/http/forward';
import { playoffRoute } from '@/server/tournaments/play';

export const dynamic = 'force-dynamic';
export const POST = ported(playoffRoute);
