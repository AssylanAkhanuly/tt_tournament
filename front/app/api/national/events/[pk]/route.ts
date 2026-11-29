import { ported } from '@/server/http/forward';
import { eventDeleteRoute, eventPatchRoute } from '@/server/national/routes';

export const dynamic = 'force-dynamic';
export const PATCH = ported(eventPatchRoute);
export const DELETE = ported(eventDeleteRoute);
