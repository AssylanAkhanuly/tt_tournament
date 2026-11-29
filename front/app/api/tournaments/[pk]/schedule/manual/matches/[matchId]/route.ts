import { ported } from '@/server/http/forward';
import { manualRemoveRoute } from '@/server/tournaments/scheduleRoutes';

export const dynamic = 'force-dynamic';
export const DELETE = ported(manualRemoveRoute);
