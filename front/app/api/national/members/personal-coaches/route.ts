import { ported } from '@/server/http/forward';
import { personalCoachesRoute } from '@/server/national/routes';

export const dynamic = 'force-dynamic';
export const GET = ported(personalCoachesRoute);
