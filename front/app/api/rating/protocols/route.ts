import { ported } from '@/server/http/forward';
import { protocolCreateRoute, protocolsRoute } from '@/server/rating/routes';

export const dynamic = 'force-dynamic';
export const GET = ported(protocolsRoute);
export const POST = ported(protocolCreateRoute);
