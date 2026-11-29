import { ported } from '@/server/http/forward';
import { candidatesRoute } from '@/server/rating/routes';

export const dynamic = 'force-dynamic';
export const GET = ported(candidatesRoute);
