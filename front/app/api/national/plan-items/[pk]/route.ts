import { ported } from '@/server/http/forward';
import { planItemDeleteRoute, planItemPatchRoute } from '@/server/national/routes';

export const dynamic = 'force-dynamic';
export const PATCH = ported(planItemPatchRoute);
export const DELETE = ported(planItemDeleteRoute);
