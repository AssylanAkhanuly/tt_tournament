import { ported } from '@/server/http/forward';
import { teamMembersRoute } from '@/server/league/routes';

export const dynamic = 'force-dynamic';
export const POST = ported(teamMembersRoute);
