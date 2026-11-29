import { ported } from '@/server/http/forward';
import { refreshRoute } from '@/server/users/routes';

export const dynamic = 'force-dynamic';
export const POST = ported(refreshRoute);
