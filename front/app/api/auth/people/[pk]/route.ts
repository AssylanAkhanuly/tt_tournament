import { ported } from '@/server/http/forward';
import { personRoute } from '@/server/users/routes';

export const dynamic = 'force-dynamic';
export const GET = ported(personRoute);
