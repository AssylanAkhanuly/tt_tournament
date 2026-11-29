import { ported } from '@/server/http/forward';
import { planItemAddRoute } from '@/server/national/routes';

export const dynamic = 'force-dynamic';
export const POST = ported(planItemAddRoute);
