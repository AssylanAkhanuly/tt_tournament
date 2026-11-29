import { ported } from '@/server/http/forward';
import { activeMatchRoute } from '@/server/tournaments/live';

export const dynamic = 'force-dynamic';
export const GET = ported(activeMatchRoute);
