import { ported } from '@/server/http/forward';
import { checkPhoneRoute } from '@/server/users/routes';

export const dynamic = 'force-dynamic';
export const POST = ported(checkPhoneRoute);
