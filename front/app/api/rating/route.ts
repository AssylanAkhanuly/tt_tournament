import { ported } from '@/server/http/forward';
import { listRoute } from '@/server/rating/routes';

export const dynamic = 'force-dynamic';
export const GET = ported(listRoute);
