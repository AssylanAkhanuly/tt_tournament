import { ported } from '@/server/http/forward';
import { switchRoute } from '@/server/users/routes';

export const dynamic = 'force-dynamic';
export const POST = ported(switchRoute);
