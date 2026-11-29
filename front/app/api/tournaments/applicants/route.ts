import { ported } from '@/server/http/forward';
import { applicantsRoute } from '@/server/tournaments/core';

export const dynamic = 'force-dynamic';
export const GET = ported(applicantsRoute);
