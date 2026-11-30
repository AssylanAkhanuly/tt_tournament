import { invitationCreateRoute, invitationsListRoute } from '@/server/users/invitations';

export const dynamic = 'force-dynamic';
export const GET = invitationsListRoute;
export const POST = invitationCreateRoute;
