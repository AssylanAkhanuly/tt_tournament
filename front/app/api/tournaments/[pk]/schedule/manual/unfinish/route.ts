import { ported } from '@/server/http/forward';
import { manualUnfinishRoute } from '@/server/tournaments/scheduleRoutes';

export const dynamic = 'force-dynamic';
export const POST = ported(manualUnfinishRoute);
