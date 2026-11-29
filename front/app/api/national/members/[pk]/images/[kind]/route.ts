import { ported } from '@/server/http/forward';
import { imageDeleteRoute, imageUploadRoute } from '@/server/national/routes';

export const dynamic = 'force-dynamic';
export const POST = ported(imageUploadRoute);
export const DELETE = ported(imageDeleteRoute);
