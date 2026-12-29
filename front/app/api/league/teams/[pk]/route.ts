import { teamDeleteRoute, teamPatchRoute, teamRoute } from '@/server/league/applicationRoutes';

export const dynamic = 'force-dynamic';
export const GET = teamRoute;
export const PATCH = teamPatchRoute;
export const DELETE = teamDeleteRoute;
