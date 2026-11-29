import { ported } from '@/server/http/forward';
import { eventCreateRoute, eventsRoute } from '@/server/national/routes';

export const dynamic = 'force-dynamic';
export const GET = ported(eventsRoute);
export const POST = ported(eventCreateRoute);
