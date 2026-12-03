import { feedbackListRoute, feedbackPostRoute } from '@/server/site/contactsRoutes';

// Обратная связь ✳ (03.12.2026, SITE.md): POST — гость с формы «Контакты», GET — кабинет администратора.
export const dynamic = 'force-dynamic';
export const GET = feedbackListRoute;
export const POST = feedbackPostRoute;
