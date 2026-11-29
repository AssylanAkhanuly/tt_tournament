import { ported } from '@/server/http/forward';
import { sportDeleteRoute } from '@/server/national/routes';

export const dynamic = 'force-dynamic';
export const DELETE = ported(sportDeleteRoute);
