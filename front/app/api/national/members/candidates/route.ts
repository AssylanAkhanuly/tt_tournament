import { ported } from '@/server/http/forward';
import { candidatesRoute } from '@/server/national/routes';

export const dynamic = 'force-dynamic';
export const GET = ported(candidatesRoute);
