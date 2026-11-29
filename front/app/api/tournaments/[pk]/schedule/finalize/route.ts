import { ported } from '@/server/http/forward';
import { scheduleActionRoute } from '@/server/tournaments/scheduleRoutes';

export const dynamic = 'force-dynamic';
export const POST = ported(scheduleActionRoute('finalize'));
