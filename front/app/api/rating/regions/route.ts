import { ported } from '@/server/http/forward';
import { regionsRoute } from '@/server/rating/routes';

export const dynamic = 'force-dynamic';
export const GET = ported(regionsRoute);
