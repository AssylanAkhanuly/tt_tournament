import { ported } from '@/server/http/forward';
import { logoutRoute } from '@/server/users/routes';

export const dynamic = 'force-dynamic';
export const POST = ported(logoutRoute);
