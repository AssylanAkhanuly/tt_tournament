import { ported } from '@/server/http/forward';
import { adminAddRoute, adminsRoute } from '@/server/clubs/routes';

export const dynamic = 'force-dynamic';
export const GET = ported(adminsRoute);
export const POST = ported(adminAddRoute);
