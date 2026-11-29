import { ported } from '@/server/http/forward';
import { rulesPatchRoute, rulesRoute } from '@/server/league/routes';

export const dynamic = 'force-dynamic';
export const GET = ported(rulesRoute);
export const PATCH = ported(rulesPatchRoute);
