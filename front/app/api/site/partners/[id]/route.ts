import { partnerRoutes } from '@/server/site/federationRoutes';

export const dynamic = 'force-dynamic';
export const GET = partnerRoutes.detail;
export const PATCH = partnerRoutes.update;
export const DELETE = partnerRoutes.remove;
