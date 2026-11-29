import { ported } from '@/server/http/forward';
import { tourRefereeRemoveRoute } from '@/server/league/routes';

export const dynamic = 'force-dynamic';
export const DELETE = ported(tourRefereeRemoveRoute);
