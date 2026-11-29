import { ported } from '@/server/http/forward';
import { planDeleteRoute, planPatchRoute } from '@/server/national/routes';

export const dynamic = 'force-dynamic';
export const PATCH = ported(planPatchRoute);
export const DELETE = ported(planDeleteRoute);
