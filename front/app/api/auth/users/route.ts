import { ported } from '@/server/http/forward';
import { userSearchRoute } from '@/server/users/routes';

export const dynamic = 'force-dynamic';
export const GET = ported(userSearchRoute);
