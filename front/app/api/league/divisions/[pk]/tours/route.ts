import { ported } from '@/server/http/forward';
import { divisionToursRoute } from '@/server/league/routes';

export const dynamic = 'force-dynamic';
export const POST = ported(divisionToursRoute);
