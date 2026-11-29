import { ported } from '@/server/http/forward';
import { groupConfirmRoute } from '@/server/tournaments/play';

export const dynamic = 'force-dynamic';
export const POST = ported(groupConfirmRoute);
