import { ported } from '@/server/http/forward';
import { meRoute } from '@/server/national/routes';

export const dynamic = 'force-dynamic';
export const GET = ported(meRoute);
