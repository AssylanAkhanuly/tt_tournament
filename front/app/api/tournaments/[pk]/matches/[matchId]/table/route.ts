import { ported } from '@/server/http/forward';
import { matchTableRoute } from '@/server/tournaments/play';

export const dynamic = 'force-dynamic';
export const PATCH = ported(matchTableRoute);
