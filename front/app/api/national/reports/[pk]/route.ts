import { ported } from '@/server/http/forward';
import { reportPatchRoute, reportRoute } from '@/server/national/routes';

export const dynamic = 'force-dynamic';
export const GET = ported(reportRoute);
export const PATCH = ported(reportPatchRoute);
