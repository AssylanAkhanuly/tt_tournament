import { ported } from '@/server/http/forward';
import { tableCreateRoute, tablesRoute } from '@/server/tournaments/play';

export const dynamic = 'force-dynamic';
export const GET = ported(tablesRoute);
export const POST = ported(tableCreateRoute);
