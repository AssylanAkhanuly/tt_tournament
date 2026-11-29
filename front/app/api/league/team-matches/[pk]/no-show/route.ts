import { ported } from '@/server/http/forward';
import { matchNoShowRoute } from '@/server/league/routes';

export const dynamic = 'force-dynamic';
export const POST = ported(matchNoShowRoute);
