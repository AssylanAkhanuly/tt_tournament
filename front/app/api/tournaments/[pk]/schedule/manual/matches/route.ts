import { ported } from '@/server/http/forward';
import { manualAddRoute } from '@/server/tournaments/scheduleRoutes';

export const dynamic = 'force-dynamic';
export const POST = ported(manualAddRoute);
