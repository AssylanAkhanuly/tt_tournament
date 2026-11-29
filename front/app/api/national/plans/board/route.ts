import { ported } from '@/server/http/forward';
import { boardRoute } from '@/server/national/routes';

export const dynamic = 'force-dynamic';
export const GET = ported(boardRoute);
