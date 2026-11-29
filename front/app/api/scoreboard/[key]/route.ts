import { ported } from '@/server/http/forward';
import { getRoute, putRoute } from '@/server/scoreboard/routes';

export const dynamic = 'force-dynamic';
export const GET = ported(getRoute);
export const PUT = ported(putRoute);
