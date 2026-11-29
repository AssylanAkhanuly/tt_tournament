import { ported } from '@/server/http/forward';
import { memberAddRoute, membersRoute } from '@/server/national/routes';

export const dynamic = 'force-dynamic';
export const GET = ported(membersRoute);
export const POST = ported(memberAddRoute);
