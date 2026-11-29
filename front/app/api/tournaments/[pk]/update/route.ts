import { ported } from '@/server/http/forward';
import { deleteRoute, updateRoute } from '@/server/tournaments/core';

export const dynamic = 'force-dynamic';
export const PATCH = ported(updateRoute);
export const DELETE = ported(deleteRoute);
