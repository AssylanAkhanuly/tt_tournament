import { ported } from '@/server/http/forward';
import { placesRoute } from '@/server/tournaments/core';

export const dynamic = 'force-dynamic';
export const GET = ported(placesRoute);
