import { ported } from '@/server/http/forward';
import { umoDeleteRoute, umoPatchRoute } from '@/server/national/routes';

export const dynamic = 'force-dynamic';
export const PATCH = ported(umoPatchRoute);
export const DELETE = ported(umoDeleteRoute);
