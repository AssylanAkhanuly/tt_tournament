import { ported } from '@/server/http/forward';
import { tourRefereeAddRoute, tourRefereesRoute } from '@/server/league/routes';

export const dynamic = 'force-dynamic';
export const GET = ported(tourRefereesRoute);
export const POST = ported(tourRefereeAddRoute);
