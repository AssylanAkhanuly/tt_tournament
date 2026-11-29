import { ported } from '@/server/http/forward';
import { historyRoute } from '@/server/national/routes';

export const dynamic = 'force-dynamic';
export const GET = ported(historyRoute);
