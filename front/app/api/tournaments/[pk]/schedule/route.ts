import { ported } from '@/server/http/forward';
import { scheduleRoute } from '@/server/tournaments/scheduleRoutes';

export const dynamic = 'force-dynamic';
export const GET = ported(scheduleRoute);
