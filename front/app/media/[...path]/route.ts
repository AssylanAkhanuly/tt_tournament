import { ported } from '@/server/http/forward';
import { mediaRoute } from '@/server/files/routes';

// Загруженные файлы (аватары, снимки сборной) — из хранилища сервера Next ✳ (29.11.2026).
export const dynamic = 'force-dynamic';
export const GET = ported(mediaRoute);
