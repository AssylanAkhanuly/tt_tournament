import { ported } from '@/server/http/forward';
import { photoDeleteRoute, photoPostRoute } from '@/server/clubs/routes';

export const dynamic = 'force-dynamic';
export const POST = ported(photoPostRoute);
export const DELETE = ported(photoDeleteRoute);
