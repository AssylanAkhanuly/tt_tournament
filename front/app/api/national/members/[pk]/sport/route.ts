import { ported } from '@/server/http/forward';
import { sportAddRoute, sportRoute } from '@/server/national/routes';

export const dynamic = 'force-dynamic';
export const GET = ported(sportRoute);
export const POST = ported(sportAddRoute);
