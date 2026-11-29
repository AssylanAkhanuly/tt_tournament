import { ported } from '@/server/http/forward';
import { tourRefereeCandidatesRoute } from '@/server/league/routes';

export const dynamic = 'force-dynamic';
export const GET = ported(tourRefereeCandidatesRoute);
