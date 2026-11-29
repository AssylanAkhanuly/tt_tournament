import { ported } from '@/server/http/forward';
import { recruitmentRoute } from '@/server/tournaments/roster';

export const dynamic = 'force-dynamic';
export const PATCH = ported(recruitmentRoute('referee'));
