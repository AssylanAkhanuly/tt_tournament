import { ported } from '@/server/http/forward';
import { myEntriesRoute } from '@/server/tournaments/roster';

export const dynamic = 'force-dynamic';
export const GET = ported(myEntriesRoute);
