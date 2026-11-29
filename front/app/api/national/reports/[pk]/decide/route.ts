import { ported } from '@/server/http/forward';
import { reportDecideRoute } from '@/server/national/routes';

export const dynamic = 'force-dynamic';
export const POST = ported(reportDecideRoute);
