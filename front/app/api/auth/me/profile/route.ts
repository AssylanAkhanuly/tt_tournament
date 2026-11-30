import { myProfilePatchRoute, myProfileRoute } from '@/server/users/profile';

export const dynamic = 'force-dynamic';
export const GET = myProfileRoute;
export const PATCH = myProfilePatchRoute;
