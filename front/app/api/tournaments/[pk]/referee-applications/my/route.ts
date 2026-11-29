import { ported } from '@/server/http/forward';
import { myApplicationDeleteRoute, myApplicationPostRoute, myApplicationRoute } from '@/server/tournaments/roster';

export const dynamic = 'force-dynamic';
export const GET = ported(myApplicationRoute);
export const POST = ported(myApplicationPostRoute);
export const DELETE = ported(myApplicationDeleteRoute);
