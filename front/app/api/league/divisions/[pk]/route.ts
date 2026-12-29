import { divisionPatchRoute } from '@/server/league/applicationRoutes';
import { divisionRoute } from '@/server/league/routes';

export const dynamic = 'force-dynamic';
export const GET = divisionRoute;
export const PATCH = divisionPatchRoute;
