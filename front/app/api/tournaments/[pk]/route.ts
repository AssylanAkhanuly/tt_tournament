import { ported } from '@/server/http/forward';
import { detailRoute } from '@/server/tournaments/core';

export const dynamic = 'force-dynamic';
export const GET = ported(detailRoute);
