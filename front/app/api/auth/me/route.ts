import { ported } from '@/server/http/forward';
import { meRoute } from '@/server/users/routes';

export const dynamic = 'force-dynamic';
export const GET = ported(meRoute);
