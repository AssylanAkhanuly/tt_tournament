import { ported } from '@/server/http/forward';
import { divisionCreateRoute, divisionsRoute } from '@/server/league/routes';

export const dynamic = 'force-dynamic';
export const GET = ported(divisionsRoute);
export const POST = ported(divisionCreateRoute);
