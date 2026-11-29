import { ported } from '@/server/http/forward';
import { medicalPostRoute, medicalRoute } from '@/server/tournaments/medical';

export const dynamic = 'force-dynamic';
export const GET = ported(medicalRoute);
export const POST = ported(medicalPostRoute);
