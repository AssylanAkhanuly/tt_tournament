import { ported } from '@/server/http/forward';
import { journalRoute } from '@/server/rating/routes';

export const dynamic = 'force-dynamic';
export const GET = ported(journalRoute);
