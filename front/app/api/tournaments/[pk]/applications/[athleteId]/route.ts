import { ported } from '@/server/http/forward';
import { entryRemoveRoute } from '@/server/tournaments/roster';

export const dynamic = 'force-dynamic';
export const DELETE = ported(entryRemoveRoute);
