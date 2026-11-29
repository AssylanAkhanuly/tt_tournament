import { ported } from '@/server/http/forward';
import { tableCreateRoute, tablesRoute } from '@/server/clubs/routes';

export const dynamic = 'force-dynamic';
export const GET = ported(tablesRoute);
export const POST = ported(tableCreateRoute);
