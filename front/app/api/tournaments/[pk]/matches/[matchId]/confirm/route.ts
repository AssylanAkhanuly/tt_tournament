import { ported } from '@/server/http/forward';
import { confirmRoute } from '@/server/tournaments/play';

export const dynamic = 'force-dynamic';
export const POST = ported(confirmRoute);
