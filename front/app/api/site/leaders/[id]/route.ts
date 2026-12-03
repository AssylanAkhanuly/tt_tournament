import { leaderRoutes } from '@/server/site/federationRoutes';

export const dynamic = 'force-dynamic';
export const GET = leaderRoutes.detail;
export const PATCH = leaderRoutes.update;
export const DELETE = leaderRoutes.remove;
