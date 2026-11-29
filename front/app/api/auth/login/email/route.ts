import { ported } from '@/server/http/forward';
import { loginEmailRoute } from '@/server/users/routes';

export const dynamic = 'force-dynamic';
export const POST = ported(loginEmailRoute);
