import { ported } from '@/server/http/forward';
import { groupMatchTableRoute } from '@/server/tournaments/play';

export const dynamic = 'force-dynamic';
export const PATCH = ported(groupMatchTableRoute);
