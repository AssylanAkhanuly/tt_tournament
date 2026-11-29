import { ported } from '@/server/http/forward';
import { seasonCreateRoute, seasonsRoute } from '@/server/league/routes';

export const dynamic = 'force-dynamic';
export const GET = ported(seasonsRoute);
export const POST = ported(seasonCreateRoute);
