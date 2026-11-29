import { ported } from '@/server/http/forward';
import { manualModeRoute } from '@/server/tournaments/scheduleRoutes';

export const dynamic = 'force-dynamic';
export const POST = ported(manualModeRoute);
