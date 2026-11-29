import { ported } from '@/server/http/forward';
import { reworkRoute } from '@/server/rating/routes';

export const dynamic = 'force-dynamic';
export const POST = ported(reworkRoute);
