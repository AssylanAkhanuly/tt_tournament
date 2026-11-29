import { ported } from '@/server/http/forward';
import { createRoute, listRoute } from '@/server/tournaments/core';

export const dynamic = 'force-dynamic';
export const GET = ported(listRoute);
export const POST = ported(createRoute);
