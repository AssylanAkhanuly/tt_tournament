import { ported } from '@/server/http/forward';
import { matchScheduleRoute } from '@/server/league/routes';

export const dynamic = 'force-dynamic';
export const PATCH = ported(matchScheduleRoute);
