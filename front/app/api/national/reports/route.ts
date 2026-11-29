import { ported } from '@/server/http/forward';
import { reportCreateRoute, reportsRoute } from '@/server/national/routes';

export const dynamic = 'force-dynamic';
export const GET = ported(reportsRoute);
export const POST = ported(reportCreateRoute);
