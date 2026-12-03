import { downloadRoute, replaceRoute } from '@/server/site/documentRoutes';

// Скачать файл документа (гостю — опубликованного) и заменить файл (администратор) ✳ 03.12.2026.
export const dynamic = 'force-dynamic';
export const GET = downloadRoute;
export const POST = replaceRoute;
