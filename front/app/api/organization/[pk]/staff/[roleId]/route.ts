import { staffUpdateRoute, staffRevokeRoute } from '@/server/organization/routes';

export const dynamic = 'force-dynamic';
export const PATCH = staffUpdateRoute;
export const DELETE = staffRevokeRoute;
