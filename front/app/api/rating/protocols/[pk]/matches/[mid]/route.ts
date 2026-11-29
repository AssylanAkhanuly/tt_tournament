import { ported } from '@/server/http/forward';
import { matchRemoveRoute } from '@/server/rating/routes';

export const dynamic = 'force-dynamic';
export const DELETE = ported(matchRemoveRoute);
