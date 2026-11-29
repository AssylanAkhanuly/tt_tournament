import { ported } from '@/server/http/forward';
import { startRoute } from '@/server/tournaments/play';

export const dynamic = 'force-dynamic';
export const POST = ported(startRoute);
