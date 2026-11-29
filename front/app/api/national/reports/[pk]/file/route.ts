import { ported } from '@/server/http/forward';
import { reportFileRoute } from '@/server/national/routes';

export const dynamic = 'force-dynamic';
export const GET = ported(reportFileRoute);
