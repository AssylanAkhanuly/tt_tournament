import { ported } from '@/server/http/forward';
import { scheduleMatchRoute } from '@/server/tournaments/scheduleRoutes';

export const dynamic = 'force-dynamic';
export const PATCH = ported(scheduleMatchRoute);
