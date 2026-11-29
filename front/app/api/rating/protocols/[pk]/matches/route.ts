import { ported } from '@/server/http/forward';
import { matchAddRoute } from '@/server/rating/routes';

export const dynamic = 'force-dynamic';
export const POST = ported(matchAddRoute);
