import { ported } from '@/server/http/forward';
import { correctionRoute } from '@/server/rating/routes';

export const dynamic = 'force-dynamic';
export const POST = ported(correctionRoute);
