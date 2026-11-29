import { ported } from '@/server/http/forward';
import { groupResetRoute } from '@/server/tournaments/play';

export const dynamic = 'force-dynamic';
export const POST = ported(groupResetRoute);
