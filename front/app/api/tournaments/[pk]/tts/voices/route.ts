import { ported } from '@/server/http/forward';
import { voicesRoute } from '@/server/tournaments/tts';

export const dynamic = 'force-dynamic';
export const GET = ported(voicesRoute);
