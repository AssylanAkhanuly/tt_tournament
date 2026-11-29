import { ported } from '@/server/http/forward';
import { tourRoute } from '@/server/league/routes';

export const dynamic = 'force-dynamic';
export const GET = ported(tourRoute);
