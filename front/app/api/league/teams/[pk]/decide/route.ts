import { ported } from '@/server/http/forward';
import { teamDecideRoute } from '@/server/league/routes';

export const dynamic = 'force-dynamic';
export const POST = ported(teamDecideRoute);
