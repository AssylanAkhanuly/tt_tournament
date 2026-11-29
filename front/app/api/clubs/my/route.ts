import { ported } from '@/server/http/forward';
import { myRoute } from '@/server/clubs/routes';

export const dynamic = 'force-dynamic';
export const GET = ported(myRoute);
