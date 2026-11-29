import { ported } from '@/server/http/forward';
import { avatarDeleteRoute, avatarPostRoute } from '@/server/users/routes';

export const dynamic = 'force-dynamic';
export const POST = ported(avatarPostRoute);
export const DELETE = ported(avatarDeleteRoute);
