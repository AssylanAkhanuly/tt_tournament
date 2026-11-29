import { ported } from '@/server/http/forward';
import { readRoute } from '@/server/notifications/routes';

export const dynamic = 'force-dynamic';
export const POST = ported(readRoute);
