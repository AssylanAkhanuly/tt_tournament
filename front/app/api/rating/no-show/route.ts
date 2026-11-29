import { ported } from '@/server/http/forward';
import { noShowRoute } from '@/server/rating/routes';

export const dynamic = 'force-dynamic';
export const POST = ported(noShowRoute);
