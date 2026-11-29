import { ported } from '@/server/http/forward';
import { memberDeleteRoute, memberPatchRoute, memberRoute } from '@/server/national/routes';

export const dynamic = 'force-dynamic';
export const GET = ported(memberRoute);
export const PATCH = ported(memberPatchRoute);
export const DELETE = ported(memberDeleteRoute);
