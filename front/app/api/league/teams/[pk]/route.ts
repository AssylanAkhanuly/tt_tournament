import { ported } from '@/server/http/forward';
import { teamRoute } from '@/server/league/routes';

export const dynamic = 'force-dynamic';
export const GET = ported(teamRoute);
