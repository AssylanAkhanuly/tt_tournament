import { ported } from '@/server/http/forward';
import { adminRemoveRoute } from '@/server/clubs/routes';

export const dynamic = 'force-dynamic';
export const DELETE = ported(adminRemoveRoute);
