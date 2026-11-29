import { ported } from '@/server/http/forward';
import { planReviewRoute } from '@/server/national/routes';

export const dynamic = 'force-dynamic';
export const POST = ported(planReviewRoute);
