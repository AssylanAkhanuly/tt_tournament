import { ported } from '@/server/http/forward';
import { matchRoute } from '@/server/league/routes';

export const dynamic = 'force-dynamic';
export const GET = ported(matchRoute);
