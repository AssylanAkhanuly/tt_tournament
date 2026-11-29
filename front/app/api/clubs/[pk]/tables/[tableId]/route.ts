import { ported } from '@/server/http/forward';
import { tableDeleteRoute, tablePatchRoute } from '@/server/clubs/routes';

export const dynamic = 'force-dynamic';
export const PATCH = ported(tablePatchRoute);
export const DELETE = ported(tableDeleteRoute);
