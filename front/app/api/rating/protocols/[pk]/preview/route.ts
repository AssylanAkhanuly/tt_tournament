import { ported } from '@/server/http/forward';
import { protocolPreviewRoute } from '@/server/rating/routes';

export const dynamic = 'force-dynamic';
export const POST = ported(protocolPreviewRoute);
