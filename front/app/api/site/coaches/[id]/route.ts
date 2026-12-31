import { coachRoutes } from '@/server/site/federationRoutes';

export const dynamic = 'force-dynamic';
export const GET = coachRoutes.detail;
export const PATCH = coachRoutes.update;
export const DELETE = coachRoutes.remove;
