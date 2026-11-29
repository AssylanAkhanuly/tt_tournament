import { ported } from '@/server/http/forward';
import { approveRoute, protocolRoute } from '@/server/rating/routes';

export const dynamic = 'force-dynamic';
export const GET = ported(protocolRoute);
export const POST = ported(approveRoute);
