import { ported } from '@/server/http/forward';
import { addByPhoneRoute } from '@/server/tournaments/roster';

export const dynamic = 'force-dynamic';
export const POST = ported(addByPhoneRoute);
