import { ported } from '@/server/http/forward';
import { streamRoute } from '@/server/scoreboard/routes';

// Поток держится до 300 с (SSE_MAX_MS), дальше EventSource переподключается сам.
export const dynamic = 'force-dynamic';
export const maxDuration = 300;
export const GET = ported(streamRoute);
