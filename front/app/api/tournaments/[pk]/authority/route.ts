import { ported } from '@/server/http/forward';
import { authorityPostRoute, authorityRoute } from '@/server/tournaments/authority';

export const dynamic = 'force-dynamic';
export const GET = ported(authorityRoute);
export const POST = ported(authorityPostRoute);
