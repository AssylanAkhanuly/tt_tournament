import { ported } from '@/server/http/forward';
import { divisionTeamsRoute } from '@/server/league/routes';

export const dynamic = 'force-dynamic';
export const POST = ported(divisionTeamsRoute);
