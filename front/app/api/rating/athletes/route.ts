import { ported } from '@/server/http/forward';
import { athletesRoute } from '@/server/rating/routes';

export const dynamic = 'force-dynamic';
export const POST = ported(athletesRoute);
