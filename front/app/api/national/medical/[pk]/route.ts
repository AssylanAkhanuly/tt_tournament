import { ported } from '@/server/http/forward';
import { medicalDeleteRoute } from '@/server/national/routes';

export const dynamic = 'force-dynamic';
export const DELETE = ported(medicalDeleteRoute);
