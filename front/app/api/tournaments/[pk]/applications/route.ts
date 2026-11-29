import { ported } from '@/server/http/forward';
import { applicationsRoute } from '@/server/tournaments/roster';

export const dynamic = 'force-dynamic';
export const POST = ported(applicationsRoute);
