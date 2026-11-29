import { ported } from '@/server/http/forward';
import { templatesRoute } from '@/server/tournaments/core';

export const dynamic = 'force-dynamic';
export const GET = ported(templatesRoute);
