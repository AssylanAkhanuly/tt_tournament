import { ported } from '@/server/http/forward';
import { planSubmitRoute } from '@/server/national/routes';

export const dynamic = 'force-dynamic';
export const POST = ported(planSubmitRoute);
