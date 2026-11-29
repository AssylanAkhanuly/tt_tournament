import { ported } from '@/server/http/forward';
import { deleteRoute, detailRoute, patchRoute } from '@/server/clubs/routes';

export const dynamic = 'force-dynamic';
export const GET = ported(detailRoute);
export const PATCH = ported(patchRoute);
export const DELETE = ported(deleteRoute);
