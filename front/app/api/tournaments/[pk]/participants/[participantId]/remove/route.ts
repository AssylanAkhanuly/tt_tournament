import { ported } from '@/server/http/forward';
import { participantRemoveRoute } from '@/server/tournaments/roster';

export const dynamic = 'force-dynamic';
export const DELETE = ported(participantRemoveRoute);
