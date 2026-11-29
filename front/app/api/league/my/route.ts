import { ported } from '@/server/http/forward';
import { myRoute } from '@/server/league/routes';

export const dynamic = 'force-dynamic';
export const GET = ported(myRoute);
