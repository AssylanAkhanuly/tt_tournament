import { memberDeleteRoute, memberPatchRoute, memberRoute } from '@/server/national/routes';

export const dynamic = 'force-dynamic';
export const GET = memberRoute;
export const PATCH = memberPatchRoute;
export const DELETE = memberDeleteRoute;
