import { ported } from '@/server/http/forward';
import { myTableRoute } from '@/server/tournaments/scoring';

export const dynamic = 'force-dynamic';
export const GET = ported(myTableRoute);
