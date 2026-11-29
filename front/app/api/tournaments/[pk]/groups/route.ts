import { ported } from '@/server/http/forward';
import { groupsRoute } from '@/server/tournaments/live';

export const dynamic = 'force-dynamic';
export const GET = ported(groupsRoute);
