import { ported } from '@/server/http/forward';
import { registerRoute } from '@/server/users/routes';

export const dynamic = 'force-dynamic';
export const POST = ported(registerRoute);
