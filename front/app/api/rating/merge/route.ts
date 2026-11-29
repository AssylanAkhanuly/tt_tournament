import { ported } from '@/server/http/forward';
import { mergeRoute } from '@/server/rating/routes';

export const dynamic = 'force-dynamic';
export const POST = ported(mergeRoute);
