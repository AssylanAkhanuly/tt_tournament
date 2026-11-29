import { ported } from '@/server/http/forward';
import { scoreRoute } from '@/server/tournaments/play';

export const dynamic = 'force-dynamic';
export const POST = ported(scoreRoute);
