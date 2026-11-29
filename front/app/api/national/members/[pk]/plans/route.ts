import { ported } from '@/server/http/forward';
import { planCreateRoute, plansRoute } from '@/server/national/routes';

export const dynamic = 'force-dynamic';
export const GET = ported(plansRoute);
export const POST = ported(planCreateRoute);
