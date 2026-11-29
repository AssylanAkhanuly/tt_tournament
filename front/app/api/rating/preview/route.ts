import { ported } from '@/server/http/forward';
import { calibrationPreviewRoute } from '@/server/rating/routes';

export const dynamic = 'force-dynamic';
export const POST = ported(calibrationPreviewRoute);
