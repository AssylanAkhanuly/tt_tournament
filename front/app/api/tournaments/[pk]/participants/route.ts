import { ported } from '@/server/http/forward';
import { participantAddRoute, participantsRoute } from '@/server/tournaments/roster';

export const dynamic = 'force-dynamic';
export const GET = ported(participantsRoute);
export const POST = ported(participantAddRoute);
