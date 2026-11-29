import { ported } from '@/server/http/forward';
import { tableCallRoute } from '@/server/tournaments/tts';

export const dynamic = 'force-dynamic';
export const POST = ported(tableCallRoute);
