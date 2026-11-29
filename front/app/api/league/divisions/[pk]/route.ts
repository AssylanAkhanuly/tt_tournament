import { ported } from '@/server/http/forward';
import { divisionRoute } from '@/server/league/routes';

export const dynamic = 'force-dynamic';
export const GET = ported(divisionRoute);
