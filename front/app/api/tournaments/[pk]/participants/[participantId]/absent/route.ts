import { ported } from '@/server/http/forward';
import { absentRoute } from '@/server/tournaments/play';

export const dynamic = 'force-dynamic';
export const PATCH = ported(absentRoute);
