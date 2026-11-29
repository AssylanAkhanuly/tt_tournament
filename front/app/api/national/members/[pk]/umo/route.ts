import { ported } from '@/server/http/forward';
import { umoAddRoute, umoRoute } from '@/server/national/routes';

export const dynamic = 'force-dynamic';
export const GET = ported(umoRoute);
export const POST = ported(umoAddRoute);
