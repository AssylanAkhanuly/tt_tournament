import { ported } from '@/server/http/forward';
import { manualFinishRoute } from '@/server/tournaments/scheduleRoutes';

export const dynamic = 'force-dynamic';
export const POST = ported(manualFinishRoute);
