import { createRoute, listRoute } from '@/server/tournaments/core';

export const dynamic = 'force-dynamic';
export const GET = listRoute;
export const POST = createRoute;
