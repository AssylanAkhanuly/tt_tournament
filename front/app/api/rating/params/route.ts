import { ported } from '@/server/http/forward';
import { paramsPatchRoute, paramsRoute } from '@/server/rating/routes';

export const dynamic = 'force-dynamic';
export const GET = ported(paramsRoute);
export const PATCH = ported(paramsPatchRoute);
