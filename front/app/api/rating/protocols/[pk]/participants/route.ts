import { ported } from '@/server/http/forward';
import { participantAddRoute } from '@/server/rating/routes';

export const dynamic = 'force-dynamic';
export const POST = ported(participantAddRoute);
