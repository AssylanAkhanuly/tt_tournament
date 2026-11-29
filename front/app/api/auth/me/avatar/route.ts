import { avatarDeleteRoute, avatarPostRoute } from '@/server/users/routes';

export const dynamic = 'force-dynamic';
export const POST = avatarPostRoute;
export const DELETE = avatarDeleteRoute;
