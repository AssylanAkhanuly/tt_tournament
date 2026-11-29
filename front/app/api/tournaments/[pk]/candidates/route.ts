import { ported } from '@/server/http/forward';
import { candidatesRoute } from '@/server/tournaments/roster';

export const dynamic = 'force-dynamic';
export const GET = ported(candidatesRoute);
