import { ported } from '@/server/http/forward';
import { removeRoute, restoreRoute } from '@/server/rating/routes';

export const dynamic = 'force-dynamic';
export const POST = ported(removeRoute);
export const DELETE = ported(restoreRoute);
