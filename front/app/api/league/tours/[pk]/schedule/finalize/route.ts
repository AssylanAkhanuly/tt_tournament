import { ported } from '@/server/http/forward';
import { tourFinalizeRoute } from '@/server/league/routes';

export const dynamic = 'force-dynamic';
export const POST = ported(tourFinalizeRoute);
