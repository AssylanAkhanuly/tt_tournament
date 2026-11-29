import { ported } from '@/server/http/forward';
import { teamResubmitRoute } from '@/server/league/routes';

export const dynamic = 'force-dynamic';
export const POST = ported(teamResubmitRoute);
