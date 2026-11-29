import { ported } from '@/server/http/forward';
import { myRoute } from '@/server/tournaments/core';

export const dynamic = 'force-dynamic';
export const GET = ported(myRoute);
