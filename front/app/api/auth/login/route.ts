import { ported } from '@/server/http/forward';
import { loginRoute } from '@/server/users/routes';

export const dynamic = 'force-dynamic';
export const POST = ported(loginRoute);
