import { ported } from '@/server/http/forward';
import { medicalAddRoute, medicalRoute } from '@/server/national/routes';

export const dynamic = 'force-dynamic';
export const GET = ported(medicalRoute);
export const POST = ported(medicalAddRoute);
