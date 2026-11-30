import { userDetailRoute, userUpdateRoute } from '@/server/users/admin';

export const dynamic = 'force-dynamic';
export const GET = userDetailRoute;
export const PATCH = userUpdateRoute;
