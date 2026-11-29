import { ported } from '@/server/http/forward';
import { applicationDecisionRoute } from '@/server/tournaments/roster';

export const dynamic = 'force-dynamic';
export const POST = ported(applicationDecisionRoute('reject'));
