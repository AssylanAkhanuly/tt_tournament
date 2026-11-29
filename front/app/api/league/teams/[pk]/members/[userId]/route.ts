import { ported } from '@/server/http/forward';
import { teamMemberRoute } from '@/server/league/routes';

export const dynamic = 'force-dynamic';
export const DELETE = ported(teamMemberRoute);
