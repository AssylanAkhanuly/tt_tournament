import { ported } from '@/server/http/forward';
import { seasonPatchRoute, seasonRoute } from '@/server/league/routes';

export const dynamic = 'force-dynamic';
export const GET = ported(seasonRoute);
export const PATCH = ported(seasonPatchRoute);
