import { relations } from "drizzle-orm/relations";
import { djangoContentType, authPermission, authGroupPermissions, authGroup, usersUserGroups, usersUser, usersUserUserPermissions, djangoAdminLog, clubsClub, clubsClubtable, clubsClubadmin, leagueLeagueseason, leagueLeaguedivision, leagueLeaguetour, leagueTeam, leagueTeammember, leagueTeammatch, leagueLeaguetourReferees, tournamentsTournament, tournamentsTournamenttable, tournamentsTournamentgroup, tournamentsScorelog, tournamentsGroupparticipant, tournamentsGroupmatch, tournamentsMatch, tournamentsTournamentagecategory, ratingRatingprofile, tournamentsRefereeapplication, ratingRatingparams, ratingRatingentry, nationalNationalteammember, tournamentsTournamenttemplate, nationalMedicalrecord, tournamentsTournamentparticipant, nationalTrainingevent, nationalPlanitem, nationalTrainingplan, nationalTravelreport, nationalTravelreportAthletes, nationalSportrecord, nationalReportaction, nationalUmoexam, nationalUmovalue, scoreboardScoreboard, notificationsNotification, tournamentsAuthoritylog, usersRole } from "./schema";

export const authPermissionRelations = relations(authPermission, ({one, many}) => ({
	djangoContentType: one(djangoContentType, {
		fields: [authPermission.contentTypeId],
		references: [djangoContentType.id]
	}),
	authGroupPermissions: many(authGroupPermissions),
	usersUserUserPermissions: many(usersUserUserPermissions),
}));

export const djangoContentTypeRelations = relations(djangoContentType, ({many}) => ({
	authPermissions: many(authPermission),
	djangoAdminLogs: many(djangoAdminLog),
}));

export const authGroupPermissionsRelations = relations(authGroupPermissions, ({one}) => ({
	authPermission: one(authPermission, {
		fields: [authGroupPermissions.permissionId],
		references: [authPermission.id]
	}),
	authGroup: one(authGroup, {
		fields: [authGroupPermissions.groupId],
		references: [authGroup.id]
	}),
}));

export const authGroupRelations = relations(authGroup, ({many}) => ({
	authGroupPermissions: many(authGroupPermissions),
	usersUserGroups: many(usersUserGroups),
}));

export const usersUserGroupsRelations = relations(usersUserGroups, ({one}) => ({
	authGroup: one(authGroup, {
		fields: [usersUserGroups.groupId],
		references: [authGroup.id]
	}),
	usersUser: one(usersUser, {
		fields: [usersUserGroups.userId],
		references: [usersUser.id]
	}),
}));

export const usersUserRelations = relations(usersUser, ({many}) => ({
	usersUserGroups: many(usersUserGroups),
	usersUserUserPermissions: many(usersUserUserPermissions),
	djangoAdminLogs: many(djangoAdminLog),
	clubsClubs: many(clubsClub),
	clubsClubadmins_addedById: many(clubsClubadmin, {
		relationName: "clubsClubadmin_addedById_usersUser_id"
	}),
	clubsClubadmins_userId: many(clubsClubadmin, {
		relationName: "clubsClubadmin_userId_usersUser_id"
	}),
	leagueTeammembers: many(leagueTeammember),
	leagueTeams_decidedById: many(leagueTeam, {
		relationName: "leagueTeam_decidedById_usersUser_id"
	}),
	leagueTeams_submittedById: many(leagueTeam, {
		relationName: "leagueTeam_submittedById_usersUser_id"
	}),
	leagueTeammatches_enteredById: many(leagueTeammatch, {
		relationName: "leagueTeammatch_enteredById_usersUser_id"
	}),
	leagueTeammatches_refereeId: many(leagueTeammatch, {
		relationName: "leagueTeammatch_refereeId_usersUser_id"
	}),
	leagueLeaguetourReferees: many(leagueLeaguetourReferees),
	tournamentsScorelogs: many(tournamentsScorelog),
	tournamentsGroupparticipants: many(tournamentsGroupparticipant),
	tournamentsGroupmatches_proposedWinnerId: many(tournamentsGroupmatch, {
		relationName: "tournamentsGroupmatch_proposedWinnerId_usersUser_id"
	}),
	tournamentsGroupmatches_player1Id: many(tournamentsGroupmatch, {
		relationName: "tournamentsGroupmatch_player1Id_usersUser_id"
	}),
	tournamentsGroupmatches_player2Id: many(tournamentsGroupmatch, {
		relationName: "tournamentsGroupmatch_player2Id_usersUser_id"
	}),
	tournamentsGroupmatches_proposedById: many(tournamentsGroupmatch, {
		relationName: "tournamentsGroupmatch_proposedById_usersUser_id"
	}),
	tournamentsGroupmatches_refereeId: many(tournamentsGroupmatch, {
		relationName: "tournamentsGroupmatch_refereeId_usersUser_id"
	}),
	tournamentsGroupmatches_resultById: many(tournamentsGroupmatch, {
		relationName: "tournamentsGroupmatch_resultById_usersUser_id"
	}),
	tournamentsGroupmatches_winnerId: many(tournamentsGroupmatch, {
		relationName: "tournamentsGroupmatch_winnerId_usersUser_id"
	}),
	tournamentsMatches_player1Id: many(tournamentsMatch, {
		relationName: "tournamentsMatch_player1Id_usersUser_id"
	}),
	tournamentsMatches_player2Id: many(tournamentsMatch, {
		relationName: "tournamentsMatch_player2Id_usersUser_id"
	}),
	tournamentsMatches_proposedById: many(tournamentsMatch, {
		relationName: "tournamentsMatch_proposedById_usersUser_id"
	}),
	tournamentsMatches_proposedWinnerId: many(tournamentsMatch, {
		relationName: "tournamentsMatch_proposedWinnerId_usersUser_id"
	}),
	tournamentsMatches_winnerId: many(tournamentsMatch, {
		relationName: "tournamentsMatch_winnerId_usersUser_id"
	}),
	ratingRatingprofiles: many(ratingRatingprofile),
	tournamentsRefereeapplications_decidedById: many(tournamentsRefereeapplication, {
		relationName: "tournamentsRefereeapplication_decidedById_usersUser_id"
	}),
	tournamentsRefereeapplications_userId: many(tournamentsRefereeapplication, {
		relationName: "tournamentsRefereeapplication_userId_usersUser_id"
	}),
	ratingRatingparams: many(ratingRatingparams),
	ratingRatingentries_createdById: many(ratingRatingentry, {
		relationName: "ratingRatingentry_createdById_usersUser_id"
	}),
	ratingRatingentries_opponentId: many(ratingRatingentry, {
		relationName: "ratingRatingentry_opponentId_usersUser_id"
	}),
	ratingRatingentries_revertedById: many(ratingRatingentry, {
		relationName: "ratingRatingentry_revertedById_usersUser_id"
	}),
	nationalNationalteammembers_addedById: many(nationalNationalteammember, {
		relationName: "nationalNationalteammember_addedById_usersUser_id"
	}),
	nationalNationalteammembers_personalCoachId: many(nationalNationalteammember, {
		relationName: "nationalNationalteammember_personalCoachId_usersUser_id"
	}),
	nationalNationalteammembers_userId: many(nationalNationalteammember, {
		relationName: "nationalNationalteammember_userId_usersUser_id"
	}),
	tournamentsTournaments_authorityHolderId: many(tournamentsTournament, {
		relationName: "tournamentsTournament_authorityHolderId_usersUser_id"
	}),
	tournamentsTournaments_createdById: many(tournamentsTournament, {
		relationName: "tournamentsTournament_createdById_usersUser_id"
	}),
	nationalMedicalrecords: many(nationalMedicalrecord),
	tournamentsTournamentparticipants_enteredById: many(tournamentsTournamentparticipant, {
		relationName: "tournamentsTournamentparticipant_enteredById_usersUser_id"
	}),
	tournamentsTournamentparticipants_medicalById: many(tournamentsTournamentparticipant, {
		relationName: "tournamentsTournamentparticipant_medicalById_usersUser_id"
	}),
	tournamentsTournamentparticipants_userId: many(tournamentsTournamentparticipant, {
		relationName: "tournamentsTournamentparticipant_userId_usersUser_id"
	}),
	nationalTrainingplans_createdById: many(nationalTrainingplan, {
		relationName: "nationalTrainingplan_createdById_usersUser_id"
	}),
	nationalTrainingplans_reviewedById: many(nationalTrainingplan, {
		relationName: "nationalTrainingplan_reviewedById_usersUser_id"
	}),
	nationalTrainingevents: many(nationalTrainingevent),
	nationalTravelreports: many(nationalTravelreport),
	nationalTravelreportAthletes: many(nationalTravelreportAthletes),
	nationalSportrecords: many(nationalSportrecord),
	nationalReportactions: many(nationalReportaction),
	nationalUmoexams: many(nationalUmoexam),
	notificationsNotifications: many(notificationsNotification),
	tournamentsAuthoritylogs_byId: many(tournamentsAuthoritylog, {
		relationName: "tournamentsAuthoritylog_byId_usersUser_id"
	}),
	tournamentsAuthoritylogs_holderId: many(tournamentsAuthoritylog, {
		relationName: "tournamentsAuthoritylog_holderId_usersUser_id"
	}),
	usersRoles_grantedById: many(usersRole, {
		relationName: "usersRole_grantedById_usersUser_id"
	}),
	usersRoles_userId: many(usersRole, {
		relationName: "usersRole_userId_usersUser_id"
	}),
}));

export const usersUserUserPermissionsRelations = relations(usersUserUserPermissions, ({one}) => ({
	authPermission: one(authPermission, {
		fields: [usersUserUserPermissions.permissionId],
		references: [authPermission.id]
	}),
	usersUser: one(usersUser, {
		fields: [usersUserUserPermissions.userId],
		references: [usersUser.id]
	}),
}));

export const djangoAdminLogRelations = relations(djangoAdminLog, ({one}) => ({
	djangoContentType: one(djangoContentType, {
		fields: [djangoAdminLog.contentTypeId],
		references: [djangoContentType.id]
	}),
	usersUser: one(usersUser, {
		fields: [djangoAdminLog.userId],
		references: [usersUser.id]
	}),
}));

export const clubsClubtableRelations = relations(clubsClubtable, ({one}) => ({
	clubsClub: one(clubsClub, {
		fields: [clubsClubtable.clubId],
		references: [clubsClub.id]
	}),
}));

export const clubsClubRelations = relations(clubsClub, ({one, many}) => ({
	clubsClubtables: many(clubsClubtable),
	usersUser: one(usersUser, {
		fields: [clubsClub.createdById],
		references: [usersUser.id]
	}),
	clubsClubadmins: many(clubsClubadmin),
	leagueTeams: many(leagueTeam),
	tournamentsTournaments: many(tournamentsTournament),
}));

export const clubsClubadminRelations = relations(clubsClubadmin, ({one}) => ({
	usersUser_addedById: one(usersUser, {
		fields: [clubsClubadmin.addedById],
		references: [usersUser.id],
		relationName: "clubsClubadmin_addedById_usersUser_id"
	}),
	clubsClub: one(clubsClub, {
		fields: [clubsClubadmin.clubId],
		references: [clubsClub.id]
	}),
	usersUser_userId: one(usersUser, {
		fields: [clubsClubadmin.userId],
		references: [usersUser.id],
		relationName: "clubsClubadmin_userId_usersUser_id"
	}),
}));

export const leagueLeaguedivisionRelations = relations(leagueLeaguedivision, ({one, many}) => ({
	leagueLeagueseason: one(leagueLeagueseason, {
		fields: [leagueLeaguedivision.seasonId],
		references: [leagueLeagueseason.id]
	}),
	leagueLeaguetours: many(leagueLeaguetour),
	leagueTeams: many(leagueTeam),
}));

export const leagueLeagueseasonRelations = relations(leagueLeagueseason, ({many}) => ({
	leagueLeaguedivisions: many(leagueLeaguedivision),
}));

export const leagueLeaguetourRelations = relations(leagueLeaguetour, ({one, many}) => ({
	leagueLeaguedivision: one(leagueLeaguedivision, {
		fields: [leagueLeaguetour.divisionId],
		references: [leagueLeaguedivision.id]
	}),
	leagueTeammatches: many(leagueTeammatch),
	leagueLeaguetourReferees: many(leagueLeaguetourReferees),
}));

export const leagueTeammemberRelations = relations(leagueTeammember, ({one}) => ({
	leagueTeam: one(leagueTeam, {
		fields: [leagueTeammember.teamId],
		references: [leagueTeam.id]
	}),
	usersUser: one(usersUser, {
		fields: [leagueTeammember.userId],
		references: [usersUser.id]
	}),
}));

export const leagueTeamRelations = relations(leagueTeam, ({one, many}) => ({
	leagueTeammembers: many(leagueTeammember),
	clubsClub: one(clubsClub, {
		fields: [leagueTeam.clubId],
		references: [clubsClub.id]
	}),
	usersUser_decidedById: one(usersUser, {
		fields: [leagueTeam.decidedById],
		references: [usersUser.id],
		relationName: "leagueTeam_decidedById_usersUser_id"
	}),
	leagueLeaguedivision: one(leagueLeaguedivision, {
		fields: [leagueTeam.divisionId],
		references: [leagueLeaguedivision.id]
	}),
	usersUser_submittedById: one(usersUser, {
		fields: [leagueTeam.submittedById],
		references: [usersUser.id],
		relationName: "leagueTeam_submittedById_usersUser_id"
	}),
	leagueTeammatches_teamAId: many(leagueTeammatch, {
		relationName: "leagueTeammatch_teamAId_leagueTeam_id"
	}),
	leagueTeammatches_teamBId: many(leagueTeammatch, {
		relationName: "leagueTeammatch_teamBId_leagueTeam_id"
	}),
}));

export const leagueTeammatchRelations = relations(leagueTeammatch, ({one}) => ({
	usersUser_enteredById: one(usersUser, {
		fields: [leagueTeammatch.enteredById],
		references: [usersUser.id],
		relationName: "leagueTeammatch_enteredById_usersUser_id"
	}),
	usersUser_refereeId: one(usersUser, {
		fields: [leagueTeammatch.refereeId],
		references: [usersUser.id],
		relationName: "leagueTeammatch_refereeId_usersUser_id"
	}),
	leagueTeam_teamAId: one(leagueTeam, {
		fields: [leagueTeammatch.teamAId],
		references: [leagueTeam.id],
		relationName: "leagueTeammatch_teamAId_leagueTeam_id"
	}),
	leagueTeam_teamBId: one(leagueTeam, {
		fields: [leagueTeammatch.teamBId],
		references: [leagueTeam.id],
		relationName: "leagueTeammatch_teamBId_leagueTeam_id"
	}),
	leagueLeaguetour: one(leagueLeaguetour, {
		fields: [leagueTeammatch.tourId],
		references: [leagueLeaguetour.id]
	}),
}));

export const leagueLeaguetourRefereesRelations = relations(leagueLeaguetourReferees, ({one}) => ({
	leagueLeaguetour: one(leagueLeaguetour, {
		fields: [leagueLeaguetourReferees.leaguetourId],
		references: [leagueLeaguetour.id]
	}),
	usersUser: one(usersUser, {
		fields: [leagueLeaguetourReferees.userId],
		references: [usersUser.id]
	}),
}));

export const tournamentsTournamenttableRelations = relations(tournamentsTournamenttable, ({one}) => ({
	tournamentsTournament: one(tournamentsTournament, {
		fields: [tournamentsTournamenttable.tournamentId],
		references: [tournamentsTournament.id]
	}),
}));

export const tournamentsTournamentRelations = relations(tournamentsTournament, ({one, many}) => ({
	tournamentsTournamenttables: many(tournamentsTournamenttable),
	tournamentsTournamentgroups: many(tournamentsTournamentgroup),
	tournamentsScorelogs: many(tournamentsScorelog),
	tournamentsMatches: many(tournamentsMatch),
	tournamentsTournamentagecategories: many(tournamentsTournamentagecategory),
	tournamentsRefereeapplications: many(tournamentsRefereeapplication),
	ratingRatingentries: many(ratingRatingentry),
	usersUser_authorityHolderId: one(usersUser, {
		fields: [tournamentsTournament.authorityHolderId],
		references: [usersUser.id],
		relationName: "tournamentsTournament_authorityHolderId_usersUser_id"
	}),
	tournamentsTournamenttemplate: one(tournamentsTournamenttemplate, {
		fields: [tournamentsTournament.templateId],
		references: [tournamentsTournamenttemplate.id]
	}),
	clubsClub: one(clubsClub, {
		fields: [tournamentsTournament.clubId],
		references: [clubsClub.id]
	}),
	usersUser_createdById: one(usersUser, {
		fields: [tournamentsTournament.createdById],
		references: [usersUser.id],
		relationName: "tournamentsTournament_createdById_usersUser_id"
	}),
	tournamentsTournamentparticipants: many(tournamentsTournamentparticipant),
	nationalTrainingevents: many(nationalTrainingevent),
	scoreboardScoreboards: many(scoreboardScoreboard),
	notificationsNotifications: many(notificationsNotification),
	tournamentsAuthoritylogs: many(tournamentsAuthoritylog),
}));

export const tournamentsTournamentgroupRelations = relations(tournamentsTournamentgroup, ({one, many}) => ({
	tournamentsTournament: one(tournamentsTournament, {
		fields: [tournamentsTournamentgroup.tournamentId],
		references: [tournamentsTournament.id]
	}),
	tournamentsGroupparticipants: many(tournamentsGroupparticipant),
	tournamentsGroupmatches: many(tournamentsGroupmatch),
}));

export const tournamentsScorelogRelations = relations(tournamentsScorelog, ({one}) => ({
	usersUser: one(usersUser, {
		fields: [tournamentsScorelog.enteredById],
		references: [usersUser.id]
	}),
	tournamentsTournament: one(tournamentsTournament, {
		fields: [tournamentsScorelog.tournamentId],
		references: [tournamentsTournament.id]
	}),
}));

export const tournamentsGroupparticipantRelations = relations(tournamentsGroupparticipant, ({one}) => ({
	tournamentsTournamentgroup: one(tournamentsTournamentgroup, {
		fields: [tournamentsGroupparticipant.groupId],
		references: [tournamentsTournamentgroup.id]
	}),
	usersUser: one(usersUser, {
		fields: [tournamentsGroupparticipant.userId],
		references: [usersUser.id]
	}),
}));

export const tournamentsGroupmatchRelations = relations(tournamentsGroupmatch, ({one, many}) => ({
	tournamentsTournamentgroup: one(tournamentsTournamentgroup, {
		fields: [tournamentsGroupmatch.groupId],
		references: [tournamentsTournamentgroup.id]
	}),
	usersUser_proposedWinnerId: one(usersUser, {
		fields: [tournamentsGroupmatch.proposedWinnerId],
		references: [usersUser.id],
		relationName: "tournamentsGroupmatch_proposedWinnerId_usersUser_id"
	}),
	usersUser_player1Id: one(usersUser, {
		fields: [tournamentsGroupmatch.player1Id],
		references: [usersUser.id],
		relationName: "tournamentsGroupmatch_player1Id_usersUser_id"
	}),
	usersUser_player2Id: one(usersUser, {
		fields: [tournamentsGroupmatch.player2Id],
		references: [usersUser.id],
		relationName: "tournamentsGroupmatch_player2Id_usersUser_id"
	}),
	usersUser_proposedById: one(usersUser, {
		fields: [tournamentsGroupmatch.proposedById],
		references: [usersUser.id],
		relationName: "tournamentsGroupmatch_proposedById_usersUser_id"
	}),
	usersUser_refereeId: one(usersUser, {
		fields: [tournamentsGroupmatch.refereeId],
		references: [usersUser.id],
		relationName: "tournamentsGroupmatch_refereeId_usersUser_id"
	}),
	usersUser_resultById: one(usersUser, {
		fields: [tournamentsGroupmatch.resultById],
		references: [usersUser.id],
		relationName: "tournamentsGroupmatch_resultById_usersUser_id"
	}),
	usersUser_winnerId: one(usersUser, {
		fields: [tournamentsGroupmatch.winnerId],
		references: [usersUser.id],
		relationName: "tournamentsGroupmatch_winnerId_usersUser_id"
	}),
	ratingRatingentries: many(ratingRatingentry),
}));

export const tournamentsMatchRelations = relations(tournamentsMatch, ({one, many}) => ({
	tournamentsMatch_loserNextId: one(tournamentsMatch, {
		fields: [tournamentsMatch.loserNextId],
		references: [tournamentsMatch.id],
		relationName: "tournamentsMatch_loserNextId_tournamentsMatch_id"
	}),
	tournamentsMatches_loserNextId: many(tournamentsMatch, {
		relationName: "tournamentsMatch_loserNextId_tournamentsMatch_id"
	}),
	usersUser_player1Id: one(usersUser, {
		fields: [tournamentsMatch.player1Id],
		references: [usersUser.id],
		relationName: "tournamentsMatch_player1Id_usersUser_id"
	}),
	usersUser_player2Id: one(usersUser, {
		fields: [tournamentsMatch.player2Id],
		references: [usersUser.id],
		relationName: "tournamentsMatch_player2Id_usersUser_id"
	}),
	usersUser_proposedById: one(usersUser, {
		fields: [tournamentsMatch.proposedById],
		references: [usersUser.id],
		relationName: "tournamentsMatch_proposedById_usersUser_id"
	}),
	usersUser_proposedWinnerId: one(usersUser, {
		fields: [tournamentsMatch.proposedWinnerId],
		references: [usersUser.id],
		relationName: "tournamentsMatch_proposedWinnerId_usersUser_id"
	}),
	tournamentsTournament: one(tournamentsTournament, {
		fields: [tournamentsMatch.tournamentId],
		references: [tournamentsTournament.id]
	}),
	usersUser_winnerId: one(usersUser, {
		fields: [tournamentsMatch.winnerId],
		references: [usersUser.id],
		relationName: "tournamentsMatch_winnerId_usersUser_id"
	}),
	tournamentsMatch_winnerNextId: one(tournamentsMatch, {
		fields: [tournamentsMatch.winnerNextId],
		references: [tournamentsMatch.id],
		relationName: "tournamentsMatch_winnerNextId_tournamentsMatch_id"
	}),
	tournamentsMatches_winnerNextId: many(tournamentsMatch, {
		relationName: "tournamentsMatch_winnerNextId_tournamentsMatch_id"
	}),
	ratingRatingentries: many(ratingRatingentry),
}));

export const tournamentsTournamentagecategoryRelations = relations(tournamentsTournamentagecategory, ({one}) => ({
	tournamentsTournament: one(tournamentsTournament, {
		fields: [tournamentsTournamentagecategory.tournamentId],
		references: [tournamentsTournament.id]
	}),
}));

export const ratingRatingprofileRelations = relations(ratingRatingprofile, ({one, many}) => ({
	usersUser: one(usersUser, {
		fields: [ratingRatingprofile.userId],
		references: [usersUser.id]
	}),
	ratingRatingentries: many(ratingRatingentry),
}));

export const tournamentsRefereeapplicationRelations = relations(tournamentsRefereeapplication, ({one}) => ({
	usersUser_decidedById: one(usersUser, {
		fields: [tournamentsRefereeapplication.decidedById],
		references: [usersUser.id],
		relationName: "tournamentsRefereeapplication_decidedById_usersUser_id"
	}),
	tournamentsTournament: one(tournamentsTournament, {
		fields: [tournamentsRefereeapplication.tournamentId],
		references: [tournamentsTournament.id]
	}),
	usersUser_userId: one(usersUser, {
		fields: [tournamentsRefereeapplication.userId],
		references: [usersUser.id],
		relationName: "tournamentsRefereeapplication_userId_usersUser_id"
	}),
}));

export const ratingRatingparamsRelations = relations(ratingRatingparams, ({one}) => ({
	usersUser: one(usersUser, {
		fields: [ratingRatingparams.updatedById],
		references: [usersUser.id]
	}),
}));

export const ratingRatingentryRelations = relations(ratingRatingentry, ({one}) => ({
	usersUser_createdById: one(usersUser, {
		fields: [ratingRatingentry.createdById],
		references: [usersUser.id],
		relationName: "ratingRatingentry_createdById_usersUser_id"
	}),
	tournamentsGroupmatch: one(tournamentsGroupmatch, {
		fields: [ratingRatingentry.groupMatchId],
		references: [tournamentsGroupmatch.id]
	}),
	tournamentsMatch: one(tournamentsMatch, {
		fields: [ratingRatingentry.matchId],
		references: [tournamentsMatch.id]
	}),
	usersUser_opponentId: one(usersUser, {
		fields: [ratingRatingentry.opponentId],
		references: [usersUser.id],
		relationName: "ratingRatingentry_opponentId_usersUser_id"
	}),
	ratingRatingprofile: one(ratingRatingprofile, {
		fields: [ratingRatingentry.profileId],
		references: [ratingRatingprofile.id]
	}),
	usersUser_revertedById: one(usersUser, {
		fields: [ratingRatingentry.revertedById],
		references: [usersUser.id],
		relationName: "ratingRatingentry_revertedById_usersUser_id"
	}),
	tournamentsTournament: one(tournamentsTournament, {
		fields: [ratingRatingentry.tournamentId],
		references: [tournamentsTournament.id]
	}),
}));

export const nationalNationalteammemberRelations = relations(nationalNationalteammember, ({one, many}) => ({
	usersUser_addedById: one(usersUser, {
		fields: [nationalNationalteammember.addedById],
		references: [usersUser.id],
		relationName: "nationalNationalteammember_addedById_usersUser_id"
	}),
	usersUser_personalCoachId: one(usersUser, {
		fields: [nationalNationalteammember.personalCoachId],
		references: [usersUser.id],
		relationName: "nationalNationalteammember_personalCoachId_usersUser_id"
	}),
	usersUser_userId: one(usersUser, {
		fields: [nationalNationalteammember.userId],
		references: [usersUser.id],
		relationName: "nationalNationalteammember_userId_usersUser_id"
	}),
	nationalMedicalrecords: many(nationalMedicalrecord),
	nationalTrainingplans: many(nationalTrainingplan),
	nationalSportrecords: many(nationalSportrecord),
	nationalUmoexams: many(nationalUmoexam),
}));

export const tournamentsTournamenttemplateRelations = relations(tournamentsTournamenttemplate, ({many}) => ({
	tournamentsTournaments: many(tournamentsTournament),
}));

export const nationalMedicalrecordRelations = relations(nationalMedicalrecord, ({one}) => ({
	nationalNationalteammember: one(nationalNationalteammember, {
		fields: [nationalMedicalrecord.memberId],
		references: [nationalNationalteammember.id]
	}),
	usersUser: one(usersUser, {
		fields: [nationalMedicalrecord.createdById],
		references: [usersUser.id]
	}),
}));

export const tournamentsTournamentparticipantRelations = relations(tournamentsTournamentparticipant, ({one}) => ({
	usersUser_enteredById: one(usersUser, {
		fields: [tournamentsTournamentparticipant.enteredById],
		references: [usersUser.id],
		relationName: "tournamentsTournamentparticipant_enteredById_usersUser_id"
	}),
	usersUser_medicalById: one(usersUser, {
		fields: [tournamentsTournamentparticipant.medicalById],
		references: [usersUser.id],
		relationName: "tournamentsTournamentparticipant_medicalById_usersUser_id"
	}),
	tournamentsTournament: one(tournamentsTournament, {
		fields: [tournamentsTournamentparticipant.tournamentId],
		references: [tournamentsTournament.id]
	}),
	usersUser_userId: one(usersUser, {
		fields: [tournamentsTournamentparticipant.userId],
		references: [usersUser.id],
		relationName: "tournamentsTournamentparticipant_userId_usersUser_id"
	}),
}));

export const nationalPlanitemRelations = relations(nationalPlanitem, ({one}) => ({
	nationalTrainingevent: one(nationalTrainingevent, {
		fields: [nationalPlanitem.eventId],
		references: [nationalTrainingevent.id]
	}),
	nationalTrainingplan: one(nationalTrainingplan, {
		fields: [nationalPlanitem.planId],
		references: [nationalTrainingplan.id]
	}),
}));

export const nationalTrainingeventRelations = relations(nationalTrainingevent, ({one, many}) => ({
	nationalPlanitems: many(nationalPlanitem),
	tournamentsTournament: one(tournamentsTournament, {
		fields: [nationalTrainingevent.tournamentId],
		references: [tournamentsTournament.id]
	}),
	usersUser: one(usersUser, {
		fields: [nationalTrainingevent.createdById],
		references: [usersUser.id]
	}),
	nationalTravelreports: many(nationalTravelreport),
}));

export const nationalTrainingplanRelations = relations(nationalTrainingplan, ({one, many}) => ({
	nationalPlanitems: many(nationalPlanitem),
	nationalNationalteammember: one(nationalNationalteammember, {
		fields: [nationalTrainingplan.memberId],
		references: [nationalNationalteammember.id]
	}),
	usersUser_createdById: one(usersUser, {
		fields: [nationalTrainingplan.createdById],
		references: [usersUser.id],
		relationName: "nationalTrainingplan_createdById_usersUser_id"
	}),
	usersUser_reviewedById: one(usersUser, {
		fields: [nationalTrainingplan.reviewedById],
		references: [usersUser.id],
		relationName: "nationalTrainingplan_reviewedById_usersUser_id"
	}),
}));

export const nationalTravelreportRelations = relations(nationalTravelreport, ({one, many}) => ({
	nationalTrainingevent: one(nationalTrainingevent, {
		fields: [nationalTravelreport.eventId],
		references: [nationalTrainingevent.id]
	}),
	usersUser: one(usersUser, {
		fields: [nationalTravelreport.authorId],
		references: [usersUser.id]
	}),
	nationalTravelreportAthletes: many(nationalTravelreportAthletes),
	nationalReportactions: many(nationalReportaction),
}));

export const nationalTravelreportAthletesRelations = relations(nationalTravelreportAthletes, ({one}) => ({
	nationalTravelreport: one(nationalTravelreport, {
		fields: [nationalTravelreportAthletes.travelreportId],
		references: [nationalTravelreport.id]
	}),
	usersUser: one(usersUser, {
		fields: [nationalTravelreportAthletes.userId],
		references: [usersUser.id]
	}),
}));

export const nationalSportrecordRelations = relations(nationalSportrecord, ({one}) => ({
	usersUser: one(usersUser, {
		fields: [nationalSportrecord.createdById],
		references: [usersUser.id]
	}),
	nationalNationalteammember: one(nationalNationalteammember, {
		fields: [nationalSportrecord.memberId],
		references: [nationalNationalteammember.id]
	}),
}));

export const nationalReportactionRelations = relations(nationalReportaction, ({one}) => ({
	nationalTravelreport: one(nationalTravelreport, {
		fields: [nationalReportaction.reportId],
		references: [nationalTravelreport.id]
	}),
	usersUser: one(usersUser, {
		fields: [nationalReportaction.byId],
		references: [usersUser.id]
	}),
}));

export const nationalUmoexamRelations = relations(nationalUmoexam, ({one, many}) => ({
	usersUser: one(usersUser, {
		fields: [nationalUmoexam.createdById],
		references: [usersUser.id]
	}),
	nationalNationalteammember: one(nationalNationalteammember, {
		fields: [nationalUmoexam.memberId],
		references: [nationalNationalteammember.id]
	}),
	nationalUmovalues: many(nationalUmovalue),
}));

export const nationalUmovalueRelations = relations(nationalUmovalue, ({one}) => ({
	nationalUmoexam: one(nationalUmoexam, {
		fields: [nationalUmovalue.examId],
		references: [nationalUmoexam.id]
	}),
}));

export const scoreboardScoreboardRelations = relations(scoreboardScoreboard, ({one}) => ({
	tournamentsTournament: one(tournamentsTournament, {
		fields: [scoreboardScoreboard.tournamentId],
		references: [tournamentsTournament.id]
	}),
}));

export const notificationsNotificationRelations = relations(notificationsNotification, ({one}) => ({
	tournamentsTournament: one(tournamentsTournament, {
		fields: [notificationsNotification.tournamentId],
		references: [tournamentsTournament.id]
	}),
	usersUser: one(usersUser, {
		fields: [notificationsNotification.userId],
		references: [usersUser.id]
	}),
}));

export const tournamentsAuthoritylogRelations = relations(tournamentsAuthoritylog, ({one}) => ({
	tournamentsTournament: one(tournamentsTournament, {
		fields: [tournamentsAuthoritylog.tournamentId],
		references: [tournamentsTournament.id]
	}),
	usersUser_byId: one(usersUser, {
		fields: [tournamentsAuthoritylog.byId],
		references: [usersUser.id],
		relationName: "tournamentsAuthoritylog_byId_usersUser_id"
	}),
	usersUser_holderId: one(usersUser, {
		fields: [tournamentsAuthoritylog.holderId],
		references: [usersUser.id],
		relationName: "tournamentsAuthoritylog_holderId_usersUser_id"
	}),
}));

export const usersRoleRelations = relations(usersRole, ({one}) => ({
	usersUser_grantedById: one(usersUser, {
		fields: [usersRole.grantedById],
		references: [usersUser.id],
		relationName: "usersRole_grantedById_usersUser_id"
	}),
	usersUser_userId: one(usersUser, {
		fields: [usersRole.userId],
		references: [usersUser.id],
		relationName: "usersRole_userId_usersUser_id"
	}),
}));