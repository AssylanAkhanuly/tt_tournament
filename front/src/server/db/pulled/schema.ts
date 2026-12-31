import { pgTable, index, unique, varchar, timestamp, boolean, uuid, foreignKey, check, bigint, integer, text, smallint, date, jsonb, numeric, uniqueIndex, primaryKey } from "drizzle-orm/pg-core"
import { sql } from "drizzle-orm"



export const usersUser = pgTable("users_user", {
	password: varchar({ length: 128 }).notNull(),
	lastLogin: timestamp("last_login", { withTimezone: true, mode: 'string' }),
	isSuperuser: boolean("is_superuser").notNull(),
	id: uuid().primaryKey().notNull(),
	phone: varchar({ length: 20 }).notNull(),
	name: varchar({ length: 150 }).notNull(),
	isActive: boolean("is_active").notNull(),
	isStaff: boolean("is_staff").notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).notNull(),
	avatar: varchar({ length: 100 }),
	email: varchar({ length: 254 }),
	// Снимок «в рост» ✳ (09.12.2026, миграция 0023).
	figure: varchar({ length: 100 }),
	// Проверочная учётка ✳ 28.12.2026 (миграция 0036).
	isDemo: boolean("is_demo").default(false).notNull(),
}, (table) => [
	index("users_user_email_243f6e77_like").using("btree", table.email.asc().nullsLast().op("varchar_pattern_ops")),
	index("users_user_phone_fe37f55c_like").using("btree", table.phone.asc().nullsLast().op("varchar_pattern_ops")),
	unique("users_user_phone_key").on(table.phone),
	unique("users_user_email_key").on(table.email),
]);

export const clubsClubtable = pgTable("clubs_clubtable", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedByDefaultAsIdentity({ name: "clubs_clubtable_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	number: integer().notNull(),
	name: varchar({ length: 100 }).notNull(),
	isActive: boolean("is_active").notNull(),
	clubId: uuid("club_id").notNull(),
}, (table) => [
	index("clubs_clubtable_club_id_eb98c976").using("btree", table.clubId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.clubId],
			foreignColumns: [clubsClub.id],
			name: "clubs_clubtable_club_id_eb98c976_fk_clubs_club_id"
		}).onDelete("cascade"),
	unique("clubs_clubtable_club_id_number_66fcbdc9_uniq").on(table.clubId, table.number),
	check("clubs_clubtable_number_check", sql`number >= 0`),
]);

export const clubsClub = pgTable("clubs_club", {
	id: uuid().primaryKey().notNull(),
	name: varchar({ length: 200 }).notNull(),
	description: text().notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).notNull(),
	createdById: uuid("created_by_id"),
	photo: varchar({ length: 100 }),
}, (table) => [
	index("clubs_club_created_by_id_6dbc9809").using("btree", table.createdById.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.createdById],
			foreignColumns: [usersUser.id],
			name: "clubs_club_created_by_id_6dbc9809_fk_users_user_id"
		}).onDelete("set null"),
]);

export const clubsClubadmin = pgTable("clubs_clubadmin", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedByDefaultAsIdentity({ name: "clubs_clubadmin_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	addedAt: timestamp("added_at", { withTimezone: true, mode: 'string' }).notNull(),
	addedById: uuid("added_by_id"),
	clubId: uuid("club_id").notNull(),
	userId: uuid("user_id").notNull(),
}, (table) => [
	index("clubs_clubadmin_added_by_id_cd7ffa21").using("btree", table.addedById.asc().nullsLast().op("uuid_ops")),
	index("clubs_clubadmin_club_id_8b6596a9").using("btree", table.clubId.asc().nullsLast().op("uuid_ops")),
	index("clubs_clubadmin_user_id_fc1e490e").using("btree", table.userId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.clubId],
			foreignColumns: [clubsClub.id],
			name: "clubs_clubadmin_club_id_8b6596a9_fk_clubs_club_id"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.userId],
			foreignColumns: [usersUser.id],
			name: "clubs_clubadmin_user_id_fc1e490e_fk_users_user_id"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.addedById],
			foreignColumns: [usersUser.id],
			name: "clubs_clubadmin_added_by_id_cd7ffa21_fk_users_user_id"
		}).onDelete("set null"),
	unique("clubs_clubadmin_club_id_user_id_d75db461_uniq").on(table.clubId, table.userId),
]);

export const leagueLeaguerules = pgTable("league_leaguerules", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedByDefaultAsIdentity({ name: "league_leaguerules_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	order: varchar({ length: 80 }).notNull(),
	players: smallint().notNull(),
	winsNeeded: smallint("wins_needed").notNull(),
	gamesToWin: smallint("games_to_win").notNull(),
	pointsWin: smallint("points_win").notNull(),
	pointsLoss: smallint("points_loss").notNull(),
	pointsNoShow: smallint("points_no_show").notNull(),
	promote: smallint().notNull(),
	relegate: smallint().notNull(),
	squadMax: smallint("squad_max").notNull(),
	squadMin: smallint("squad_min").default(3).notNull(),
	officialsMax: smallint("officials_max").default(4).notNull(),
	tourMin: smallint("tour_min").default(3).notNull(),
	tourMax: smallint("tour_max").default(5).notNull(),
}, (table) => [
	check("league_leaguerules_players_check", sql`players >= 0`),
	check("league_leaguerules_wins_needed_check", sql`wins_needed >= 0`),
	check("league_leaguerules_games_to_win_check", sql`games_to_win >= 0`),
	check("league_leaguerules_points_win_check", sql`points_win >= 0`),
	check("league_leaguerules_points_loss_check", sql`points_loss >= 0`),
	check("league_leaguerules_points_no_show_check", sql`points_no_show >= 0`),
	check("league_leaguerules_promote_check", sql`promote >= 0`),
	check("league_leaguerules_relegate_check", sql`relegate >= 0`),
	check("league_leaguerules_squad_max_check", sql`squad_max >= 0`),
]);

export const leagueLeaguedivision = pgTable("league_leaguedivision", {
	id: uuid().primaryKey().notNull(),
	gender: varchar({ length: 1 }).notNull(),
	name: varchar({ length: 80 }).notNull(),
	level: smallint().notNull(),
	seasonId: uuid("season_id").notNull(),
	fee: numeric({ precision: 12, scale: 2 }),
}, (table) => [
	index("league_leaguedivision_season_id_739e697d").using("btree", table.seasonId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.seasonId],
			foreignColumns: [leagueLeagueseason.id],
			name: "league_leaguedivisio_season_id_739e697d_fk_league_le"
		}),
	unique("league_leaguedivision_season_id_gender_level_e6151e11_uniq").on(table.gender, table.level, table.seasonId),
	check("league_leaguedivision_level_check", sql`level >= 0`),
]);

export const leagueLeaguetour = pgTable("league_leaguetour", {
	id: uuid().primaryKey().notNull(),
	number: smallint().notNull(),
	city: varchar({ length: 120 }).notNull(),
	startsOn: date("starts_on"),
	divisionId: uuid("division_id").notNull(),
	scheduleDays: jsonb("schedule_days").notNull(),
	scheduleMatchMinutes: smallint("schedule_match_minutes").notNull(),
	scheduleStatus: varchar("schedule_status", { length: 8 }).notNull(),
	scheduleTables: smallint("schedule_tables").notNull(),
	noTableReferees: boolean("no_table_referees").default(false).notNull(),
	// Судейский контур тура ✳ (0009_league_season_close.sql).
	chiefRefereeId: uuid("chief_referee_id"),
	protocolClosedAt: timestamp("protocol_closed_at", { withTimezone: true, mode: 'string' }),
	protocolClosedById: uuid("protocol_closed_by_id"),
	finalizedAt: timestamp("finalized_at", { withTimezone: true, mode: 'string' }),
}, (table) => [
	index("league_leaguetour_division_id_e449f609").using("btree", table.divisionId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.divisionId],
			foreignColumns: [leagueLeaguedivision.id],
			name: "league_leaguetour_division_id_e449f609_fk_league_le"
		}).onDelete("cascade"),
	unique("league_leaguetour_division_id_number_b4554337_uniq").on(table.divisionId, table.number),
	check("league_leaguetour_number_check", sql`number >= 0`),
	check("league_leaguetour_schedule_match_minutes_check", sql`schedule_match_minutes >= 0`),
	check("league_leaguetour_schedule_tables_check", sql`schedule_tables >= 0`),
]);

export const leagueTeammember = pgTable("league_teammember", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedByDefaultAsIdentity({ name: "league_teammember_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).notNull(),
	teamId: uuid("team_id").notNull(),
	userId: uuid("user_id").notNull(),
}, (table) => [
	index("league_teammember_team_id_3e1b799a").using("btree", table.teamId.asc().nullsLast().op("uuid_ops")),
	index("league_teammember_user_id_ba14c3aa").using("btree", table.userId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.teamId],
			foreignColumns: [leagueTeam.id],
			name: "league_teammember_team_id_3e1b799a_fk_league_team_id"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.userId],
			foreignColumns: [usersUser.id],
			name: "league_teammember_user_id_ba14c3aa_fk_users_user_id"
		}).onDelete("cascade"),
	unique("league_teammember_team_id_user_id_b4ec0229_uniq").on(table.teamId, table.userId),
]);

export const leagueLeagueseason = pgTable("league_leagueseason", {
	id: uuid().primaryKey().notNull(),
	year: smallint().notNull(),
	name: varchar({ length: 80 }).notNull(),
	registrationOpen: boolean("registration_open").notNull(),
	registrationUntil: date("registration_until"),
	closed: boolean().notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).notNull(),
	// Итоги сезона ✳ (0009_league_season_close.sql).
	closedAt: timestamp("closed_at", { withTimezone: true, mode: 'string' }),
	closedById: uuid("closed_by_id"),
}, (table) => [
	check("league_leagueseason_year_check", sql`year >= 0`),
]);

export const leagueTeam = pgTable("league_team", {
	id: uuid().primaryKey().notNull(),
	name: varchar({ length: 120 }).notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).notNull(),
	clubId: uuid("club_id"),
	divisionId: uuid("division_id").notNull(),
	submittedById: uuid("submitted_by_id"),
	status: varchar({ length: 12 }).notNull(),
	decisionComment: text("decision_comment").notNull(),
	decidedById: uuid("decided_by_id"),
	decidedAt: timestamp("decided_at", { withTimezone: true, mode: 'string' }),
	// Заявка команды ✳ (0037_league_application.sql).
	ownerId: uuid("owner_id"),
	country: varchar({ length: 60 }).default('Казахстан').notNull(),
	city: varchar({ length: 120 }).default('').notNull(),
	submittedAt: timestamp("submitted_at", { withTimezone: true, mode: 'string' }),
	paymentStatus: varchar("payment_status", { length: 10 }).default('none').notNull(),
	paymentAmount: numeric("payment_amount", { precision: 12, scale: 2 }),
	paymentReason: varchar("payment_reason", { length: 500 }).default('').notNull(),
	paymentById: uuid("payment_by_id"),
	paymentAt: timestamp("payment_at", { withTimezone: true, mode: 'string' }),
	receiptFile: varchar("receipt_file", { length: 300 }).default('').notNull(),
	receiptAt: timestamp("receipt_at", { withTimezone: true, mode: 'string' }),
	squadOk: boolean("squad_ok").default(false).notNull(),
	squadById: uuid("squad_by_id"),
	squadAt: timestamp("squad_at", { withTimezone: true, mode: 'string' }),
}, (table) => [
	index("league_team_club_id_38a96b35").using("btree", table.clubId.asc().nullsLast().op("uuid_ops")),
	index("league_team_decided_by_id_841a646c").using("btree", table.decidedById.asc().nullsLast().op("uuid_ops")),
	index("league_team_division_id_cf569a5f").using("btree", table.divisionId.asc().nullsLast().op("uuid_ops")),
	index("league_team_submitted_by_id_3ac61e22").using("btree", table.submittedById.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.clubId],
			foreignColumns: [clubsClub.id],
			name: "league_team_club_id_38a96b35_fk_clubs_club_id"
		}),
	foreignKey({
			columns: [table.divisionId],
			foreignColumns: [leagueLeaguedivision.id],
			name: "league_team_division_id_cf569a5f_fk_league_leaguedivision_id"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.submittedById],
			foreignColumns: [usersUser.id],
			name: "league_team_submitted_by_id_3ac61e22_fk_users_user_id"
		}).onDelete("set null"),
	foreignKey({
			columns: [table.decidedById],
			foreignColumns: [usersUser.id],
			name: "league_team_decided_by_id_841a646c_fk_users_user_id"
		}).onDelete("set null"),
	unique("league_team_division_id_name_00ac9575_uniq").on(table.divisionId, table.name),
]);

export const leagueTeammatch = pgTable("league_teammatch", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedByDefaultAsIdentity({ name: "league_teammatch_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	status: varchar({ length: 10 }).notNull(),
	lineupA: jsonb("lineup_a").notNull(),
	lineupB: jsonb("lineup_b").notNull(),
	rubbers: jsonb().notNull(),
	points: jsonb().default([]).notNull(),
	noShow: varchar("no_show", { length: 1 }).notNull(),
	rubbersA: smallint("rubbers_a").notNull(),
	rubbersB: smallint("rubbers_b").notNull(),
	winner: varchar({ length: 1 }).notNull(),
	enteredAt: timestamp("entered_at", { withTimezone: true, mode: 'string' }),
	enteredById: uuid("entered_by_id"),
	teamAId: uuid("team_a_id").notNull(),
	teamBId: uuid("team_b_id").notNull(),
	tourId: uuid("tour_id").notNull(),
	roundNumber: smallint("round_number"),
	scheduledAt: timestamp("scheduled_at", { withTimezone: true, mode: 'string' }),
	table: smallint(),
	refereeId: uuid("referee_id"),
}, (table) => [
	index("league_teammatch_entered_by_id_f2c3112c").using("btree", table.enteredById.asc().nullsLast().op("uuid_ops")),
	index("league_teammatch_referee_id_4ec0b988").using("btree", table.refereeId.asc().nullsLast().op("uuid_ops")),
	index("league_teammatch_team_a_id_e0644b05").using("btree", table.teamAId.asc().nullsLast().op("uuid_ops")),
	index("league_teammatch_team_b_id_47698620").using("btree", table.teamBId.asc().nullsLast().op("uuid_ops")),
	index("league_teammatch_tour_id_a8d14996").using("btree", table.tourId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.tourId],
			foreignColumns: [leagueLeaguetour.id],
			name: "league_teammatch_tour_id_a8d14996_fk_league_leaguetour_id"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.teamAId],
			foreignColumns: [leagueTeam.id],
			name: "league_teammatch_team_a_id_e0644b05_fk_league_team_id"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.teamBId],
			foreignColumns: [leagueTeam.id],
			name: "league_teammatch_team_b_id_47698620_fk_league_team_id"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.enteredById],
			foreignColumns: [usersUser.id],
			name: "league_teammatch_entered_by_id_f2c3112c_fk_users_user_id"
		}).onDelete("set null"),
	foreignKey({
			columns: [table.refereeId],
			foreignColumns: [usersUser.id],
			name: "league_teammatch_referee_id_4ec0b988_fk_users_user_id"
		}).onDelete("set null"),
	check("league_teammatch_rubbers_a_check", sql`rubbers_a >= 0`),
	check("league_teammatch_rubbers_b_check", sql`rubbers_b >= 0`),
	check("league_teammatch_round_number_check", sql`round_number >= 0`),
	check("league_teammatch_table_check", sql`"table" >= 0`),
]);

export const leagueLeaguetourReferees = pgTable("league_leaguetour_referees", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedByDefaultAsIdentity({ name: "league_leaguetour_referees_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	leaguetourId: uuid("leaguetour_id").notNull(),
	userId: uuid("user_id").notNull(),
}, (table) => [
	index("league_leaguetour_referees_leaguetour_id_0d56b744").using("btree", table.leaguetourId.asc().nullsLast().op("uuid_ops")),
	index("league_leaguetour_referees_user_id_c9e3d15c").using("btree", table.userId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.leaguetourId],
			foreignColumns: [leagueLeaguetour.id],
			name: "league_leaguetour_re_leaguetour_id_0d56b744_fk_league_le"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.userId],
			foreignColumns: [usersUser.id],
			name: "league_leaguetour_referees_user_id_c9e3d15c_fk_users_user_id"
		}).onDelete("cascade"),
	unique("league_leaguetour_referees_leaguetour_id_user_id_518173c7_uniq").on(table.leaguetourId, table.userId),
]);

export const tournamentsTournamenttable = pgTable("tournaments_tournamenttable", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedByDefaultAsIdentity({ name: "tournaments_tournamenttable_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	number: integer().notNull(),
	name: varchar({ length: 100 }).notNull(),
	isActive: boolean("is_active").notNull(),
	tournamentId: uuid("tournament_id").notNull(),
}, (table) => [
	index("tournaments_tournamenttable_tournament_id_6f022941").using("btree", table.tournamentId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.tournamentId],
			foreignColumns: [tournamentsTournament.id],
			name: "tournaments_tourname_tournament_id_6f022941_fk_tournamen"
		}).onDelete("cascade"),
	unique("tournaments_tournamenttable_tournament_id_number_6898aba3_uniq").on(table.number, table.tournamentId),
	check("tournaments_tournamenttable_number_check", sql`number >= 0`),
]);

export const tournamentsTournamentgroup = pgTable("tournaments_tournamentgroup", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedByDefaultAsIdentity({ name: "tournaments_tournamentgroup_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	name: varchar({ length: 10 }).notNull(),
	order: integer().notNull(),
	tournamentId: uuid("tournament_id").notNull(),
}, (table) => [
	index("tournaments_tournamentgroup_tournament_id_3512c99c").using("btree", table.tournamentId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.tournamentId],
			foreignColumns: [tournamentsTournament.id],
			name: "tournaments_tourname_tournament_id_3512c99c_fk_tournamen"
		}).onDelete("cascade"),
	unique("tournaments_tournamentgroup_tournament_id_name_71473987_uniq").on(table.name, table.tournamentId),
	check("tournaments_tournamentgroup_order_check", sql`"order" >= 0`),
]);

export const tournamentsScorelog = pgTable("tournaments_scorelog", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedByDefaultAsIdentity({ name: "tournaments_scorelog_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	enteredByName: varchar("entered_by_name", { length: 150 }).notNull(),
	kind: varchar({ length: 12 }).notNull(),
	matchLabel: varchar("match_label", { length: 80 }).notNull(),
	player1Name: varchar("player1_name", { length: 150 }).notNull(),
	player2Name: varchar("player2_name", { length: 150 }).notNull(),
	score1: integer(),
	score2: integer(),
	winnerName: varchar("winner_name", { length: 150 }).notNull(),
	action: varchar({ length: 12 }).notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).notNull(),
	enteredById: uuid("entered_by_id"),
	tournamentId: uuid("tournament_id").notNull(),
	reason: varchar({ length: 300 }).default('').notNull(),
}, (table) => [
	index("tournaments_scorelog_entered_by_id_0cef0a7c").using("btree", table.enteredById.asc().nullsLast().op("uuid_ops")),
	index("tournaments_scorelog_tournament_id_0f78f41e").using("btree", table.tournamentId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.tournamentId],
			foreignColumns: [tournamentsTournament.id],
			name: "tournaments_scorelog_tournament_id_0f78f41e_fk_tournamen"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.enteredById],
			foreignColumns: [usersUser.id],
			name: "tournaments_scorelog_entered_by_id_0cef0a7c_fk_users_user_id"
		}).onDelete("set null"),
]);

export const tournamentsGroupparticipant = pgTable("tournaments_groupparticipant", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedByDefaultAsIdentity({ name: "tournaments_groupparticipant_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	points: integer().notNull(),
	wins: integer().notNull(),
	losses: integer().notNull(),
	diff: integer().notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	groupId: bigint("group_id", { mode: "number" }).notNull(),
	userId: uuid("user_id").notNull(),
	seed: integer().notNull(),
}, (table) => [
	index("tournaments_groupparticipant_group_id_c11d996e").using("btree", table.groupId.asc().nullsLast().op("int8_ops")),
	index("tournaments_groupparticipant_user_id_7b5685b0").using("btree", table.userId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.groupId],
			foreignColumns: [tournamentsTournamentgroup.id],
			name: "tournaments_grouppar_group_id_c11d996e_fk_tournamen"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.userId],
			foreignColumns: [usersUser.id],
			name: "tournaments_groupparticipant_user_id_7b5685b0_fk_users_user_id"
		}).onDelete("cascade"),
	unique("tournaments_groupparticipant_group_id_user_id_4c233b0d_uniq").on(table.groupId, table.userId),
	check("tournaments_groupparticipant_seed_check", sql`seed >= 0`),
]);

export const tournamentsGroupmatch = pgTable("tournaments_groupmatch", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedByDefaultAsIdentity({ name: "tournaments_groupmatch_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	matchNumber: integer("match_number").notNull(),
	score1: integer(),
	score2: integer(),
	status: varchar({ length: 20 }).notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	groupId: bigint("group_id", { mode: "number" }).notNull(),
	player1Id: uuid("player1_id").notNull(),
	player2Id: uuid("player2_id").notNull(),
	winnerId: uuid("winner_id"),
	tableNumber: integer("table_number"),
	isWalkover: boolean("is_walkover").notNull(),
	proposedAt: timestamp("proposed_at", { withTimezone: true, mode: 'string' }),
	proposedById: uuid("proposed_by_id"),
	proposedScore1: integer("proposed_score1"),
	proposedScore2: integer("proposed_score2"),
	proposedWinnerId: uuid("proposed_winner_id"),
	refereeId: uuid("referee_id"),
	roundNumber: smallint("round_number"),
	scheduledAt: timestamp("scheduled_at", { withTimezone: true, mode: 'string' }),
	games: jsonb().notNull(),
	resultAt: timestamp("result_at", { withTimezone: true, mode: 'string' }),
	resultById: uuid("result_by_id"),
	// Вызов пары на стол ✳ (09.12.2026, миграция 0024): когда и кем вызвана, «без судьи» — счёт вносит игрок.
	calledAt: timestamp("called_at", { withTimezone: true, mode: 'string' }),
	calledById: uuid("called_by_id"),
	noReferee: boolean("no_referee").default(false).notNull(),
	// Ход командной встречи ✳ (30.12.2026, миграция 0041).
	team: jsonb(),
}, (table) => [
	index("tournaments_groupmatch_group_id_a07cfce6").using("btree", table.groupId.asc().nullsLast().op("int8_ops")),
	index("tournaments_groupmatch_player1_id_9bfbcbe0").using("btree", table.player1Id.asc().nullsLast().op("uuid_ops")),
	index("tournaments_groupmatch_player2_id_414206d7").using("btree", table.player2Id.asc().nullsLast().op("uuid_ops")),
	index("tournaments_groupmatch_proposed_by_id_784e502c").using("btree", table.proposedById.asc().nullsLast().op("uuid_ops")),
	index("tournaments_groupmatch_proposed_winner_id_a8fd7ace").using("btree", table.proposedWinnerId.asc().nullsLast().op("uuid_ops")),
	index("tournaments_groupmatch_referee_id_e5b02837").using("btree", table.refereeId.asc().nullsLast().op("uuid_ops")),
	index("tournaments_groupmatch_result_by_id_f85d50b1").using("btree", table.resultById.asc().nullsLast().op("uuid_ops")),
	index("tournaments_groupmatch_winner_id_c0009bc6").using("btree", table.winnerId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.groupId],
			foreignColumns: [tournamentsTournamentgroup.id],
			name: "tournaments_groupmat_group_id_a07cfce6_fk_tournamen"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.player1Id],
			foreignColumns: [usersUser.id],
			name: "tournaments_groupmatch_player1_id_9bfbcbe0_fk_users_user_id"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.player2Id],
			foreignColumns: [usersUser.id],
			name: "tournaments_groupmatch_player2_id_414206d7_fk_users_user_id"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.winnerId],
			foreignColumns: [usersUser.id],
			name: "tournaments_groupmatch_winner_id_c0009bc6_fk_users_user_id"
		}).onDelete("set null"),
	foreignKey({
			columns: [table.refereeId],
			foreignColumns: [usersUser.id],
			name: "tournaments_groupmatch_referee_id_e5b02837_fk_users_user_id"
		}).onDelete("set null"),
	foreignKey({
			columns: [table.proposedWinnerId],
			foreignColumns: [usersUser.id],
			name: "tournaments_groupmat_proposed_winner_id_a8fd7ace_fk_users_use"
		}).onDelete("set null"),
	foreignKey({
			columns: [table.proposedById],
			foreignColumns: [usersUser.id],
			name: "tournaments_groupmatch_proposed_by_id_784e502c_fk_users_user_id"
		}).onDelete("set null"),
	foreignKey({
			columns: [table.resultById],
			foreignColumns: [usersUser.id],
			name: "tournaments_groupmatch_result_by_id_f85d50b1_fk_users_user_id"
		}).onDelete("set null"),
	unique("tournaments_groupmatch_group_id_match_number_8a1ecfec_uniq").on(table.groupId, table.matchNumber),
	check("tournaments_groupmatch_match_number_check", sql`match_number >= 0`),
	check("tournaments_groupmatch_table_number_check", sql`table_number >= 0`),
	check("tournaments_groupmatch_round_number_check", sql`round_number >= 0`),
]);

export const tournamentsMatch = pgTable("tournaments_match", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedByDefaultAsIdentity({ name: "tournaments_match_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	roundNumber: integer("round_number").notNull(),
	matchNumber: integer("match_number").notNull(),
	score1: integer(),
	score2: integer(),
	status: varchar({ length: 20 }).notNull(),
	player1Id: uuid("player1_id"),
	player2Id: uuid("player2_id"),
	tournamentId: uuid("tournament_id").notNull(),
	winnerId: uuid("winner_id"),
	tableNumber: integer("table_number"),
	isConsolation: boolean("is_consolation").notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	loserNextId: bigint("loser_next_id", { mode: "number" }),
	loserNextSlot: smallint("loser_next_slot"),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	winnerNextId: bigint("winner_next_id", { mode: "number" }),
	winnerNextSlot: smallint("winner_next_slot"),
	placeHi: integer("place_hi"),
	placeLo: integer("place_lo"),
	isWalkover: boolean("is_walkover").notNull(),
	proposedAt: timestamp("proposed_at", { withTimezone: true, mode: 'string' }),
	proposedById: uuid("proposed_by_id"),
	proposedScore1: integer("proposed_score1"),
	proposedScore2: integer("proposed_score2"),
	proposedWinnerId: uuid("proposed_winner_id"),
	refereeId: uuid("referee_id"),
	scheduledAt: timestamp("scheduled_at", { withTimezone: true, mode: 'string' }),
	games: jsonb().default([]).notNull(),
	resultAt: timestamp("result_at", { withTimezone: true, mode: 'string' }),
	resultById: uuid("result_by_id"),
	// Вызов пары на стол ✳ (09.12.2026, миграция 0024): когда и кем вызвана, «без судьи» — счёт вносит игрок.
	calledAt: timestamp("called_at", { withTimezone: true, mode: 'string' }),
	calledById: uuid("called_by_id"),
	noReferee: boolean("no_referee").default(false).notNull(),
	// Ход командной встречи ✳ (30.12.2026, миграция 0041).
	team: jsonb(),
	// Подгруппа ✳ (30.12.2026, миграция 0043); пусто — финал или обычная сетка.
	pool: smallint(),
}, (table) => [
	index("tournaments_match_loser_next_id_87cb4a48").using("btree", table.loserNextId.asc().nullsLast().op("int8_ops")),
	index("tournaments_match_player1_id_03c37d4d").using("btree", table.player1Id.asc().nullsLast().op("uuid_ops")),
	index("tournaments_match_player2_id_81f39a64").using("btree", table.player2Id.asc().nullsLast().op("uuid_ops")),
	index("tournaments_match_proposed_by_id_35e63e38").using("btree", table.proposedById.asc().nullsLast().op("uuid_ops")),
	index("tournaments_match_proposed_winner_id_d3b56cc9").using("btree", table.proposedWinnerId.asc().nullsLast().op("uuid_ops")),
	index("tournaments_match_tournament_id_443e00bf").using("btree", table.tournamentId.asc().nullsLast().op("uuid_ops")),
	index("tournaments_match_winner_id_ed61fef2").using("btree", table.winnerId.asc().nullsLast().op("uuid_ops")),
	index("tournaments_match_winner_next_id_880a85aa").using("btree", table.winnerNextId.asc().nullsLast().op("int8_ops")),
	index("tournaments_match_referee_idx").using("btree", table.refereeId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.tournamentId],
			foreignColumns: [tournamentsTournament.id],
			name: "tournaments_match_tournament_id_443e00bf_fk_tournamen"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.player1Id],
			foreignColumns: [usersUser.id],
			name: "tournaments_match_player1_id_03c37d4d_fk_users_user_id"
		}).onDelete("set null"),
	foreignKey({
			columns: [table.player2Id],
			foreignColumns: [usersUser.id],
			name: "tournaments_match_player2_id_81f39a64_fk_users_user_id"
		}).onDelete("set null"),
	foreignKey({
			columns: [table.winnerId],
			foreignColumns: [usersUser.id],
			name: "tournaments_match_winner_id_ed61fef2_fk_users_user_id"
		}).onDelete("set null"),
	foreignKey({
			columns: [table.winnerNextId],
			foreignColumns: [table.id],
			name: "tournaments_match_winner_next_id_880a85aa_fk_tournamen"
		}).onDelete("set null"),
	foreignKey({
			columns: [table.refereeId],
			foreignColumns: [usersUser.id],
			name: "tournaments_match_referee_id_fkey"
		}).onDelete("set null"),
	foreignKey({
			columns: [table.resultById],
			foreignColumns: [usersUser.id],
			name: "tournaments_match_result_by_id_fkey"
		}).onDelete("set null"),
	foreignKey({
			columns: [table.loserNextId],
			foreignColumns: [table.id],
			name: "tournaments_match_loser_next_id_87cb4a48_fk_tournamen"
		}).onDelete("set null"),
	foreignKey({
			columns: [table.proposedWinnerId],
			foreignColumns: [usersUser.id],
			name: "tournaments_match_proposed_winner_id_d3b56cc9_fk_users_user_id"
		}).onDelete("set null"),
	foreignKey({
			columns: [table.proposedById],
			foreignColumns: [usersUser.id],
			name: "tournaments_match_proposed_by_id_35e63e38_fk_users_user_id"
		}).onDelete("set null"),
	uniqueIndex("tournaments_match_place_uniq").on(table.tournamentId, sql`coalesce(${table.pool}, 0)`, table.roundNumber, table.matchNumber),
	check("tournaments_match_round_number_check", sql`round_number >= 0`),
	check("tournaments_match_match_number_check", sql`match_number >= 0`),
	check("tournaments_match_score1_check", sql`score1 >= 0`),
	check("tournaments_match_score2_check", sql`score2 >= 0`),
	check("tournaments_match_table_number_check", sql`table_number >= 0`),
	check("tournaments_match_loser_next_slot_check", sql`loser_next_slot >= 0`),
	check("tournaments_match_winner_next_slot_check", sql`winner_next_slot >= 0`),
	check("tournaments_match_place_hi_check", sql`place_hi >= 0`),
	check("tournaments_match_place_lo_check", sql`place_lo >= 0`),
	check("tournaments_match_proposed_score1_check", sql`proposed_score1 >= 0`),
	check("tournaments_match_proposed_score2_check", sql`proposed_score2 >= 0`),
]);

export const tournamentsTournamentagecategory = pgTable("tournaments_tournamentagecategory", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedByDefaultAsIdentity({ name: "tournaments_tournamentagecategory_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	name: varchar({ length: 80 }).notNull(),
	bornFrom: date("born_from").notNull(),
	bornTo: date("born_to").notNull(),
	order: smallint().notNull(),
	tournamentId: uuid("tournament_id").notNull(),
}, (table) => [
	index("tournaments_tournamentagecategory_tournament_id_50a9501c").using("btree", table.tournamentId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.tournamentId],
			foreignColumns: [tournamentsTournament.id],
			name: "tournaments_tourname_tournament_id_50a9501c_fk_tournamen"
		}).onDelete("cascade"),
	check("tournaments_tournamentagecategory_order_check", sql`"order" >= 0`),
]);

export const ratingRatingprofile = pgTable("rating_ratingprofile", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedByDefaultAsIdentity({ name: "rating_ratingprofile_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	value: numeric({ precision: 6, scale:  2 }).notNull(),
	origin: varchar({ length: 10 }).notNull(),
	startValue: numeric("start_value", { precision: 6, scale:  2 }).notNull(),
	ittfPosition: integer("ittf_position"),
	matchesPlayed: integer("matches_played").notNull(),
	wins: integer().notNull(),
	losses: integer().notNull(),
	noShows: integer("no_shows").notNull(),
	lastMatchAt: date("last_match_at"),
	status: varchar({ length: 12 }).notNull(),
	sex: varchar({ length: 1 }).notNull(),
	birthYear: integer("birth_year"),
	region: varchar({ length: 120 }).notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).notNull(),
	userId: uuid("user_id").notNull(),
	birthDate: date("birth_date"),
	removedAt: timestamp("removed_at", { withTimezone: true, mode: 'string' }),
}, (table) => [
	index("rating_rati_status_14c9f6_idx").using("btree", table.status.asc().nullsLast().op("text_ops")),
	index("rating_rati_value_af1e38_idx").using("btree", table.value.desc().nullsFirst().op("numeric_ops")),
	foreignKey({
			columns: [table.userId],
			foreignColumns: [usersUser.id],
			name: "rating_ratingprofile_user_id_7a85509d_fk_users_user_id"
		}).onDelete("cascade"),
	unique("rating_ratingprofile_user_id_key").on(table.userId),
	check("rating_ratingprofile_ittf_position_check", sql`ittf_position >= 0`),
	check("rating_ratingprofile_matches_played_check", sql`matches_played >= 0`),
	check("rating_ratingprofile_wins_check", sql`wins >= 0`),
	check("rating_ratingprofile_losses_check", sql`losses >= 0`),
	check("rating_ratingprofile_no_shows_check", sql`no_shows >= 0`),
	check("rating_ratingprofile_birth_year_check", sql`birth_year >= 0`),
]);

export const tournamentsRefereeapplication = pgTable("tournaments_refereeapplication", {
	id: uuid().primaryKey().notNull(),
	positions: jsonb().notNull(),
	status: varchar({ length: 16 }).notNull(),
	position: varchar({ length: 32 }).notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).notNull(),
	decidedAt: timestamp("decided_at", { withTimezone: true, mode: 'string' }),
	decidedById: uuid("decided_by_id"),
	tournamentId: uuid("tournament_id").notNull(),
	userId: uuid("user_id").notNull(),
}, (table) => [
	index("tournaments_refereeapplication_decided_by_id_df098df8").using("btree", table.decidedById.asc().nullsLast().op("uuid_ops")),
	index("tournaments_refereeapplication_tournament_id_6684eb35").using("btree", table.tournamentId.asc().nullsLast().op("uuid_ops")),
	index("tournaments_refereeapplication_user_id_150b8989").using("btree", table.userId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.tournamentId],
			foreignColumns: [tournamentsTournament.id],
			name: "tournaments_refereea_tournament_id_6684eb35_fk_tournamen"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.userId],
			foreignColumns: [usersUser.id],
			name: "tournaments_refereea_user_id_150b8989_fk_users_use"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.decidedById],
			foreignColumns: [usersUser.id],
			name: "tournaments_refereea_decided_by_id_df098df8_fk_users_use"
		}).onDelete("set null"),
	unique("tournaments_refereeappli_tournament_id_user_id_be1f8eac_uniq").on(table.tournamentId, table.userId),
]);

export const ratingRatingparams = pgTable("rating_ratingparams", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedByDefaultAsIdentity({ name: "rating_ratingparams_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	name: varchar({ length: 120 }).notNull(),
	isActive: boolean("is_active").notNull(),
	d: numeric({ precision: 6, scale:  2 }).notNull(),
	kStandard: numeric("k_standard", { precision: 6, scale:  3 }).notNull(),
	kTransition: numeric("k_transition", { precision: 6, scale:  3 }).notNull(),
	maxDelta: numeric("max_delta", { precision: 6, scale:  2 }).notNull(),
	capInTransition: boolean("cap_in_transition").notNull(),
	ittfRMax: numeric("ittf_r_max", { precision: 6, scale:  2 }).notNull(),
	ittfK: numeric("ittf_k", { precision: 6, scale:  2 }).notNull(),
	transitionMatches: integer("transition_matches").notNull(),
	cTop: numeric("c_top", { precision: 4, scale:  2 }).notNull(),
	cRepublic: numeric("c_republic", { precision: 4, scale:  2 }).notNull(),
	cRegion: numeric("c_region", { precision: 4, scale:  2 }).notNull(),
	cAmateur: numeric("c_amateur", { precision: 4, scale:  2 }).notNull(),
	pFirst: numeric("p_first", { precision: 4, scale:  2 }).notNull(),
	pSecond: numeric("p_second", { precision: 4, scale:  2 }).notNull(),
	pThird: numeric("p_third", { precision: 4, scale:  2 }).notNull(),
	minRating: numeric("min_rating", { precision: 6, scale:  2 }).notNull(),
	prizeMode: varchar("prize_mode", { length: 16 }).notNull(),
	baseline: varchar({ length: 16 }).notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).notNull(),
	updatedById: uuid("updated_by_id"),
}, (table) => [
	index("rating_ratingparams_updated_by_id_07babc55").using("btree", table.updatedById.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.updatedById],
			foreignColumns: [usersUser.id],
			name: "rating_ratingparams_updated_by_id_07babc55_fk_users_user_id"
		}).onDelete("set null"),
	check("rating_ratingparams_transition_matches_check", sql`transition_matches >= 0`),
]);

export const ratingRatingentry = pgTable("rating_ratingentry", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedByDefaultAsIdentity({ name: "rating_ratingentry_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	kind: varchar({ length: 12 }).notNull(),
	occurredAt: date("occurred_at").notNull(),
	score: varchar({ length: 12 }).notNull(),
	won: boolean(),
	before: numeric({ precision: 6, scale:  2 }).notNull(),
	delta: numeric({ precision: 6, scale:  2 }).notNull(),
	after: numeric({ precision: 6, scale:  2 }).notNull(),
	expected: numeric({ precision: 6, scale:  4 }),
	d: numeric({ precision: 6, scale:  2 }),
	k: numeric({ precision: 6, scale:  3 }),
	c: numeric({ precision: 4, scale:  2 }),
	p: numeric({ precision: 4, scale:  2 }),
	capped: boolean().notNull(),
	transition: boolean().notNull(),
	reason: text().notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).notNull(),
	isReverted: boolean("is_reverted").notNull(),
	revertedAt: timestamp("reverted_at", { withTimezone: true, mode: 'string' }),
	createdById: uuid("created_by_id"),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	groupMatchId: bigint("group_match_id", { mode: "number" }),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	matchId: bigint("match_id", { mode: "number" }),
	opponentId: uuid("opponent_id"),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	profileId: bigint("profile_id", { mode: "number" }).notNull(),
	revertedById: uuid("reverted_by_id"),
	tournamentId: uuid("tournament_id"),
}, (table) => [
	index("rating_rati_profile_8bfced_idx").using("btree", table.profileId.asc().nullsLast().op("int8_ops"), table.occurredAt.desc().nullsFirst().op("date_ops")),
	index("rating_rati_tournam_ecfbc5_idx").using("btree", table.tournamentId.asc().nullsLast().op("uuid_ops")),
	index("rating_ratingentry_created_by_id_73b4cc20").using("btree", table.createdById.asc().nullsLast().op("uuid_ops")),
	index("rating_ratingentry_group_match_id_c27c1bc0").using("btree", table.groupMatchId.asc().nullsLast().op("int8_ops")),
	index("rating_ratingentry_match_id_a3caa01b").using("btree", table.matchId.asc().nullsLast().op("int8_ops")),
	index("rating_ratingentry_opponent_id_c783736b").using("btree", table.opponentId.asc().nullsLast().op("uuid_ops")),
	index("rating_ratingentry_profile_id_48fb82c9").using("btree", table.profileId.asc().nullsLast().op("int8_ops")),
	index("rating_ratingentry_reverted_by_id_0a164c21").using("btree", table.revertedById.asc().nullsLast().op("uuid_ops")),
	index("rating_ratingentry_tournament_id_51f7a27a").using("btree", table.tournamentId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.profileId],
			foreignColumns: [ratingRatingprofile.id],
			name: "rating_ratingentry_profile_id_48fb82c9_fk_rating_ra"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.tournamentId],
			foreignColumns: [tournamentsTournament.id],
			name: "rating_ratingentry_tournament_id_51f7a27a_fk_tournamen"
		}).onDelete("set null"),
	foreignKey({
			columns: [table.matchId],
			foreignColumns: [tournamentsMatch.id],
			name: "rating_ratingentry_match_id_a3caa01b_fk_tournaments_match_id"
		}).onDelete("set null"),
	foreignKey({
			columns: [table.groupMatchId],
			foreignColumns: [tournamentsGroupmatch.id],
			name: "rating_ratingentry_group_match_id_c27c1bc0_fk_tournamen"
		}).onDelete("set null"),
	foreignKey({
			columns: [table.opponentId],
			foreignColumns: [usersUser.id],
			name: "rating_ratingentry_opponent_id_c783736b_fk_users_user_id"
		}).onDelete("set null"),
	foreignKey({
			columns: [table.createdById],
			foreignColumns: [usersUser.id],
			name: "rating_ratingentry_created_by_id_73b4cc20_fk_users_user_id"
		}).onDelete("set null"),
	foreignKey({
			columns: [table.revertedById],
			foreignColumns: [usersUser.id],
			name: "rating_ratingentry_reverted_by_id_0a164c21_fk_users_user_id"
		}).onDelete("set null"),
]);

export const tournamentsTournamenttemplate = pgTable("tournaments_tournamenttemplate", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedByDefaultAsIdentity({ name: "tournaments_tournamenttemplate_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	code: varchar({ length: 40 }).notNull(),
	name: varchar({ length: 120 }).notNull(),
	category: varchar({ length: 16 }).notNull(),
	isTeam: boolean("is_team").notNull(),
	applicantKinds: jsonb("applicant_kinds").notNull(),
	participantLimit: integer("participant_limit"),
	regionQuota: smallint("region_quota"),
	order: smallint().notNull(),
	annualFeeRequired: boolean("annual_fee_required").default(false).notNull(),
}, (table) => [
	index("tournaments_tournamenttemplate_code_936b9d9b_like").using("btree", table.code.asc().nullsLast().op("varchar_pattern_ops")),
	unique("tournaments_tournamenttemplate_code_key").on(table.code),
	check("tournaments_tournamenttemplate_participant_limit_check", sql`participant_limit >= 0`),
	check("tournaments_tournamenttemplate_region_quota_check", sql`region_quota >= 0`),
	check("tournaments_tournamenttemplate_order_check", sql`"order" >= 0`),
]);

export const nationalNationalteammember = pgTable("national_nationalteammember", {
	id: uuid().primaryKey().notNull(),
	squad: varchar({ length: 16 }).notNull(),
	ageGroup: varchar("age_group", { length: 16 }).notNull(),
	addedAt: timestamp("added_at", { withTimezone: true, mode: 'string' }).notNull(),
	addedById: uuid("added_by_id"),
	userId: uuid("user_id").notNull(),
	personalCoachId: uuid("personal_coach_id"),
	avatar: varchar({ length: 100 }).notNull(),
	figure: varchar({ length: 100 }).notNull(),
	// Основная, пара или сурдо команда ✳ (24.12.2026, миграция 0028).
	division: varchar({ length: 8 }).default('main').notNull(),
}, (table) => [
	index("national_nationalteammember_added_by_id_e6a648ac").using("btree", table.addedById.asc().nullsLast().op("uuid_ops")),
	index("national_nationalteammember_personal_coach_id_de2b79e7").using("btree", table.personalCoachId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.userId],
			foreignColumns: [usersUser.id],
			name: "national_nationalteammember_user_id_944d70b0_fk_users_user_id"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.personalCoachId],
			foreignColumns: [usersUser.id],
			name: "national_nationaltea_personal_coach_id_de2b79e7_fk_users_use"
		}).onDelete("set null"),
	foreignKey({
			columns: [table.addedById],
			foreignColumns: [usersUser.id],
			name: "national_nationaltea_added_by_id_e6a648ac_fk_users_use"
		}).onDelete("set null"),
	unique("national_nationalteammember_user_id_key").on(table.userId),
]);

export const tournamentsTournament = pgTable("tournaments_tournament", {
	id: uuid().primaryKey().notNull(),
	name: varchar({ length: 200 }).notNull(),
	description: text().notNull(),
	joinToken: uuid("join_token").notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).notNull(),
	startsAt: timestamp("starts_at", { withTimezone: true, mode: 'string' }),
	createdById: uuid("created_by_id").notNull(),
	status: varchar({ length: 20 }).notNull(),
	clubId: uuid("club_id"),
	format: varchar({ length: 30 }).notNull(),
	groupSize: integer("group_size").notNull(),
	isRating: boolean("is_rating").notNull(),
	level: varchar({ length: 16 }).notNull(),
	noThirdPlaceMatch: boolean("no_third_place_match").notNull(),
	gamesToWin: smallint("games_to_win").notNull(),
	refereeRecruitmentOpen: boolean("referee_recruitment_open").notNull(),
	refereeRecruitmentUntil: date("referee_recruitment_until"),
	ageMax: smallint("age_max"),
	ageMin: smallint("age_min"),
	city: varchar({ length: 120 }).notNull(),
	endsAt: date("ends_at"),
	venue: varchar({ length: 200 }).notNull(),
	playerRecruitmentOpen: boolean("player_recruitment_open").notNull(),
	playerRecruitmentUntil: date("player_recruitment_until"),
	scheduleMatchMinutes: smallint("schedule_match_minutes").notNull(),
	scheduleStatus: varchar("schedule_status", { length: 8 }).notNull(),
	scheduleTables: smallint("schedule_tables").notNull(),
	scheduleDays: jsonb("schedule_days").notNull(),
	region: varchar({ length: 120 }).notNull(),
	resultsMode: varchar("results_mode", { length: 8 }).notNull(),
	finishedAt: timestamp("finished_at", { withTimezone: true, mode: 'string' }),
	applicantKinds: jsonb("applicant_kinds").notNull(),
	category: varchar({ length: 16 }).notNull(),
	participantLimit: integer("participant_limit"),
	regionQuota: smallint("region_quota"),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	templateId: bigint("template_id", { mode: "number" }),
	ratingMax: numeric("rating_max", { precision: 6, scale:  2 }),
	ratingMin: numeric("rating_min", { precision: 6, scale:  2 }),
	sex: varchar({ length: 1 }).notNull(),
	authorityHolderId: uuid("authority_holder_id"),
	authoritySince: timestamp("authority_since", { withTimezone: true, mode: 'string' }),
	scheduleSubmittedAt: timestamp("schedule_submitted_at", { withTimezone: true, mode: 'string' }),
	// Согласование расписания с ГСК ✳ (01.12.2026, миграция 0013).
	scheduleReturnNote: varchar("schedule_return_note", { length: 1000 }).default('').notNull(),
	protocolClosedAt: timestamp("protocol_closed_at", { withTimezone: true, mode: 'string' }),
	protocolClosedById: uuid("protocol_closed_by_id"),
	cancelledAt: timestamp("cancelled_at", { withTimezone: true, mode: 'string' }),
	cancelReason: varchar("cancel_reason", { length: 500 }).default('').notNull(),
	// Настройки судей ✳ (07.12.2026, миграция 0017): без судей стола и отдельный приём заявок остальных должностей.
	noTableReferees: boolean("no_table_referees").default(false).notNull(),
	// Годовой взнос ✳ (08.12.2026, миграция 0021, FEES.md): неоплаченный обязательный взнос блокирует заявку.
	annualFeeRequired: boolean("annual_fee_required").default(false).notNull(),
	// Документы к заявке ✳ (09.12.2026, миграция 0022).
	documentsRequired: boolean("documents_required").default(false).notNull(),
	// Основная, пара или сурдо ✳ (24.12.2026, миграция 0028; структура сайта федерации).
	division: varchar({ length: 8 }).default('main').notNull(),
	brigadeRecruitmentPositions: jsonb("brigade_recruitment_positions").$type<string[]>().default([]).notNull(),
	brigadeRecruitmentUntil: date("brigade_recruitment_until"),
	// Разряд ✳ (30.12.2026, миграция 0041): singles | doubles | team.
	discipline: varchar({ length: 8 }).default('singles').notNull(),
	eventId: uuid("event_id"),
	// «Подгруппы и финал» ✳ (30.12.2026, миграция 0043).
	poolCount: smallint("pool_count").default(4).notNull(),
	// Жеребьёвка групп ✳ (30.12.2026, миграция 0044; groupDraw.ts).
	drawPlaces: jsonb("draw_places").$type<number[]>().default([]).notNull(),
	drawPot: smallint("draw_pot").default(4).notNull(),
	groupDraw: jsonb("group_draw"),
	poolAdvance: smallint("pool_advance").default(4).notNull(),
	finalFormat: varchar("final_format", { length: 30 }).default('double_elimination').notNull(),
	lowerFinal: boolean("lower_final").default(false).notNull(),
	playPlaces: boolean("play_places").default(true).notNull(),
}, (table) => [
	index("tournaments_tournament_authority_holder_id_a54c85ba").using("btree", table.authorityHolderId.asc().nullsLast().op("uuid_ops")),
	index("tournaments_tournament_club_id_de87b47a").using("btree", table.clubId.asc().nullsLast().op("uuid_ops")),
	index("tournaments_tournament_created_by_id_8e4f0604").using("btree", table.createdById.asc().nullsLast().op("uuid_ops")),
	index("tournaments_tournament_template_id_5282a13d").using("btree", table.templateId.asc().nullsLast().op("int8_ops")),
	foreignKey({
			columns: [table.clubId],
			foreignColumns: [clubsClub.id],
			name: "tournaments_tournament_club_id_de87b47a_fk_clubs_club_id"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.createdById],
			foreignColumns: [usersUser.id],
			name: "tournaments_tournament_created_by_id_8e4f0604_fk_users_user_id"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.authorityHolderId],
			foreignColumns: [usersUser.id],
			name: "tournaments_tourname_authority_holder_id_a54c85ba_fk_users_use"
		}).onDelete("set null"),
	foreignKey({
			columns: [table.templateId],
			foreignColumns: [tournamentsTournamenttemplate.id],
			name: "tournaments_tourname_template_id_5282a13d_fk_tournamen"
		}).onDelete("set null"),
	foreignKey({
			columns: [table.protocolClosedById],
			foreignColumns: [usersUser.id],
			name: "tournaments_tournament_protocol_closed_by_id_fkey"
		}).onDelete("set null"),
	unique("tournaments_tournament_join_token_key").on(table.joinToken),
	check("tournaments_tournament_group_size_check", sql`group_size >= 0`),
	check("tournaments_tournament_games_to_win_check", sql`games_to_win >= 0`),
	check("tournaments_tournament_age_max_check", sql`age_max >= 0`),
	check("tournaments_tournament_age_min_check", sql`age_min >= 0`),
	check("tournaments_tournament_schedule_match_minutes_check", sql`schedule_match_minutes >= 0`),
	check("tournaments_tournament_schedule_tables_check", sql`schedule_tables >= 0`),
	check("tournaments_tournament_participant_limit_check", sql`participant_limit >= 0`),
	check("tournaments_tournament_region_quota_check", sql`region_quota >= 0`),
]);

export const nationalMedicalrecord = pgTable("national_medicalrecord", {
	id: uuid().primaryKey().notNull(),
	kind: varchar({ length: 16 }).notNull(),
	date: date().notNull(),
	title: varchar({ length: 200 }).notNull(),
	note: text().notNull(),
	loadLimit: varchar("load_limit", { length: 200 }).notNull(),
	until: date(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).notNull(),
	createdById: uuid("created_by_id"),
	memberId: uuid("member_id").notNull(),
}, (table) => [
	index("national_medicalrecord_created_by_id_da680a70").using("btree", table.createdById.asc().nullsLast().op("uuid_ops")),
	index("national_medicalrecord_member_id_3aa43569").using("btree", table.memberId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.memberId],
			foreignColumns: [nationalNationalteammember.id],
			name: "national_medicalreco_member_id_3aa43569_fk_national_"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.createdById],
			foreignColumns: [usersUser.id],
			name: "national_medicalrecord_created_by_id_da680a70_fk_users_user_id"
		}).onDelete("set null"),
]);

export const tournamentsTournamentparticipant = pgTable("tournaments_tournamentparticipant", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedByDefaultAsIdentity({ name: "tournaments_tournamentparticipant_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	joinedAt: timestamp("joined_at", { withTimezone: true, mode: 'string' }).notNull(),
	tournamentId: uuid("tournament_id").notNull(),
	userId: uuid("user_id").notNull(),
	ratingBefore: numeric("rating_before", { precision: 6, scale:  2 }),
	ratingChange: numeric("rating_change", { precision: 6, scale:  2 }),
	isAbsent: boolean("is_absent").notNull(),
	place: integer(),
	enteredAs: varchar("entered_as", { length: 32 }).notNull(),
	enteredById: uuid("entered_by_id"),
	medicalAt: timestamp("medical_at", { withTimezone: true, mode: 'string' }),
	medicalById: uuid("medical_by_id"),
	medicalNote: varchar("medical_note", { length: 300 }).notNull(),
	medicalStatus: varchar("medical_status", { length: 10 }).notNull(),
	// Название команды ✳ (30.12.2026, миграция 0041).
	title: varchar({ length: 120 }).default('').notNull(),
}, (table) => [
	index("tournaments_tournamentparticipant_entered_by_id_d2a29078").using("btree", table.enteredById.asc().nullsLast().op("uuid_ops")),
	index("tournaments_tournamentparticipant_medical_by_id_83104db5").using("btree", table.medicalById.asc().nullsLast().op("uuid_ops")),
	index("tournaments_tournamentparticipant_tournament_id_e2ea96f2").using("btree", table.tournamentId.asc().nullsLast().op("uuid_ops")),
	index("tournaments_tournamentparticipant_user_id_8a916d0c").using("btree", table.userId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.tournamentId],
			foreignColumns: [tournamentsTournament.id],
			name: "tournaments_tourname_tournament_id_e2ea96f2_fk_tournamen"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.userId],
			foreignColumns: [usersUser.id],
			name: "tournaments_tourname_user_id_8a916d0c_fk_users_use"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.enteredById],
			foreignColumns: [usersUser.id],
			name: "tournaments_tourname_entered_by_id_d2a29078_fk_users_use"
		}).onDelete("set null"),
	foreignKey({
			columns: [table.medicalById],
			foreignColumns: [usersUser.id],
			name: "tournaments_tourname_medical_by_id_83104db5_fk_users_use"
		}).onDelete("set null"),
	unique("tournaments_tournamentpa_tournament_id_user_id_4f4fd660_uniq").on(table.tournamentId, table.userId),
	check("tournaments_tournamentparticipant_place_check", sql`place >= 0`),
]);

// Игроки пары или команды ✳ (30.12.2026, миграция 0041).
export const tournamentsSidemember = pgTable("tournaments_sidemember", {
	id: bigint({ mode: "number" }).primaryKey().generatedByDefaultAsIdentity(),
	participantId: bigint("participant_id", { mode: "number" }).notNull().references(() => tournamentsTournamentparticipant.id, { onDelete: "cascade" }),
	tournamentId: uuid("tournament_id").notNull().references(() => tournamentsTournament.id, { onDelete: "cascade" }),
	userId: uuid("user_id").notNull().references(() => usersUser.id, { onDelete: "cascade" }),
	position: smallint().notNull(),
	medicalStatus: varchar("medical_status", { length: 10 }).default('').notNull(),
	medicalNote: varchar("medical_note", { length: 300 }).default('').notNull(),
	medicalById: uuid("medical_by_id").references(() => usersUser.id, { onDelete: "set null" }),
	medicalAt: timestamp("medical_at", { withTimezone: true, mode: 'string' }),
}, (table) => [
	index("tournaments_sidemember_participant_idx").on(table.participantId),
	index("tournaments_sidemember_user_idx").on(table.userId),
	unique("tournaments_sidemember_one_side").on(table.tournamentId, table.userId),
]);

export const nationalPlanitem = pgTable("national_planitem", {
	id: uuid().primaryKey().notNull(),
	kind: varchar({ length: 8 }).notNull(),
	title: varchar({ length: 300 }).notNull(),
	due: date(),
	done: boolean().notNull(),
	doneAt: timestamp("done_at", { withTimezone: true, mode: 'string' }),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).notNull(),
	planId: uuid("plan_id").notNull(),
	eventId: uuid("event_id"),
	startsOn: date("starts_on"),
}, (table) => [
	index("national_planitem_event_id_7eff1434").using("btree", table.eventId.asc().nullsLast().op("uuid_ops")),
	index("national_planitem_plan_id_705e18b8").using("btree", table.planId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.planId],
			foreignColumns: [nationalTrainingplan.id],
			name: "national_planitem_plan_id_705e18b8_fk_national_trainingplan_id"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.eventId],
			foreignColumns: [nationalTrainingevent.id],
			name: "national_planitem_event_id_7eff1434_fk_national_"
		}).onDelete("set null"),
]);

export const nationalTrainingplan = pgTable("national_trainingplan", {
	id: uuid().primaryKey().notNull(),
	startsOn: date("starts_on").notNull(),
	endsOn: date("ends_on").notNull(),
	goal: varchar({ length: 300 }).notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).notNull(),
	createdById: uuid("created_by_id"),
	memberId: uuid("member_id").notNull(),
	reviewComment: text("review_comment").notNull(),
	reviewedAt: timestamp("reviewed_at", { withTimezone: true, mode: 'string' }),
	reviewedById: uuid("reviewed_by_id"),
	status: varchar({ length: 16 }).notNull(),
}, (table) => [
	index("national_trainingplan_created_by_id_c4046028").using("btree", table.createdById.asc().nullsLast().op("uuid_ops")),
	index("national_trainingplan_member_id_6fbb63da").using("btree", table.memberId.asc().nullsLast().op("uuid_ops")),
	index("national_trainingplan_reviewed_by_id_3d629fdc").using("btree", table.reviewedById.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.memberId],
			foreignColumns: [nationalNationalteammember.id],
			name: "national_trainingpla_member_id_6fbb63da_fk_national_"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.reviewedById],
			foreignColumns: [usersUser.id],
			name: "national_trainingplan_reviewed_by_id_3d629fdc_fk_users_user_id"
		}).onDelete("set null"),
	foreignKey({
			columns: [table.createdById],
			foreignColumns: [usersUser.id],
			name: "national_trainingplan_created_by_id_c4046028_fk_users_user_id"
		}).onDelete("set null"),
]);

export const nationalTrainingevent = pgTable("national_trainingevent", {
	id: uuid().primaryKey().notNull(),
	kind: varchar({ length: 8 }).notNull(),
	title: varchar({ length: 200 }).notNull(),
	city: varchar({ length: 120 }).notNull(),
	startsOn: date("starts_on").notNull(),
	endsOn: date("ends_on").notNull(),
	ageGroup: varchar("age_group", { length: 16 }).notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).notNull(),
	createdById: uuid("created_by_id"),
	tournamentId: uuid("tournament_id"),
}, (table) => [
	index("national_trainingevent_created_by_id_8ae6fbcb").using("btree", table.createdById.asc().nullsLast().op("uuid_ops")),
	index("national_trainingevent_tournament_id_609d97fa").using("btree", table.tournamentId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.tournamentId],
			foreignColumns: [tournamentsTournament.id],
			name: "national_trainingeve_tournament_id_609d97fa_fk_tournamen"
		}).onDelete("set null"),
	foreignKey({
			columns: [table.createdById],
			foreignColumns: [usersUser.id],
			name: "national_trainingevent_created_by_id_8ae6fbcb_fk_users_user_id"
		}).onDelete("set null"),
]);

export const nationalTravelreport = pgTable("national_travelreport", {
	id: uuid().primaryKey().notNull(),
	ageGroup: varchar("age_group", { length: 16 }).notNull(),
	text: text().notNull(),
	file: varchar({ length: 100 }),
	status: varchar({ length: 16 }).notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).notNull(),
	authorId: uuid("author_id").notNull(),
	eventId: uuid("event_id").notNull(),
}, (table) => [
	index("national_travelreport_author_id_3f8eb1a2").using("btree", table.authorId.asc().nullsLast().op("uuid_ops")),
	index("national_travelreport_event_id_e084afd3").using("btree", table.eventId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.authorId],
			foreignColumns: [usersUser.id],
			name: "national_travelreport_author_id_3f8eb1a2_fk_users_user_id"
		}),
	foreignKey({
			columns: [table.eventId],
			foreignColumns: [nationalTrainingevent.id],
			name: "national_travelrepor_event_id_e084afd3_fk_national_"
		}),
]);

export const nationalTravelreportAthletes = pgTable("national_travelreport_athletes", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedByDefaultAsIdentity({ name: "national_travelreport_athletes_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	travelreportId: uuid("travelreport_id").notNull(),
	userId: uuid("user_id").notNull(),
}, (table) => [
	index("national_travelreport_athletes_travelreport_id_286909de").using("btree", table.travelreportId.asc().nullsLast().op("uuid_ops")),
	index("national_travelreport_athletes_user_id_002006e2").using("btree", table.userId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.travelreportId],
			foreignColumns: [nationalTravelreport.id],
			name: "national_travelrepor_travelreport_id_286909de_fk_national_"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.userId],
			foreignColumns: [usersUser.id],
			name: "national_travelrepor_user_id_002006e2_fk_users_use"
		}).onDelete("cascade"),
	unique("national_travelreport_at_travelreport_id_user_id_4cdc481a_uniq").on(table.travelreportId, table.userId),
]);

export const nationalSportrecord = pgTable("national_sportrecord", {
	id: uuid().primaryKey().notNull(),
	date: date().notNull(),
	text: text().notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).notNull(),
	createdById: uuid("created_by_id"),
	memberId: uuid("member_id").notNull(),
}, (table) => [
	index("national_sportrecord_created_by_id_157240ec").using("btree", table.createdById.asc().nullsLast().op("uuid_ops")),
	index("national_sportrecord_member_id_3c122857").using("btree", table.memberId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.memberId],
			foreignColumns: [nationalNationalteammember.id],
			name: "national_sportrecord_member_id_3c122857_fk_national_"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.createdById],
			foreignColumns: [usersUser.id],
			name: "national_sportrecord_created_by_id_157240ec_fk_users_user_id"
		}).onDelete("set null"),
]);

export const nationalReportaction = pgTable("national_reportaction", {
	id: uuid().primaryKey().notNull(),
	action: varchar({ length: 16 }).notNull(),
	comment: text().notNull(),
	at: timestamp({ withTimezone: true, mode: 'string' }).notNull(),
	byId: uuid("by_id"),
	reportId: uuid("report_id").notNull(),
}, (table) => [
	index("national_reportaction_by_id_bc43e38f").using("btree", table.byId.asc().nullsLast().op("uuid_ops")),
	index("national_reportaction_report_id_ad212955").using("btree", table.reportId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.reportId],
			foreignColumns: [nationalTravelreport.id],
			name: "national_reportactio_report_id_ad212955_fk_national_"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.byId],
			foreignColumns: [usersUser.id],
			name: "national_reportaction_by_id_bc43e38f_fk_users_user_id"
		}).onDelete("set null"),
]);

export const nationalUmoexam = pgTable("national_umoexam", {
	id: uuid().primaryKey().notNull(),
	date: date().notNull(),
	heightCm: numeric("height_cm", { precision: 5, scale:  1 }),
	stage: varchar({ length: 200 }).notNull(),
	loadNote: text("load_note").notNull(),
	illnesses: text().notNull(),
	conditions: text().notNull(),
	supplements: text().notNull(),
	note: text().notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).notNull(),
	createdById: uuid("created_by_id"),
	memberId: uuid("member_id").notNull(),
}, (table) => [
	index("national_umoexam_created_by_id_13a4af7b").using("btree", table.createdById.asc().nullsLast().op("uuid_ops")),
	index("national_umoexam_member_id_75e5541d").using("btree", table.memberId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.memberId],
			foreignColumns: [nationalNationalteammember.id],
			name: "national_umoexam_member_id_75e5541d_fk_national_"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.createdById],
			foreignColumns: [usersUser.id],
			name: "national_umoexam_created_by_id_13a4af7b_fk_users_user_id"
		}).onDelete("set null"),
]);

export const nationalUmovalue = pgTable("national_umovalue", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedByDefaultAsIdentity({ name: "national_umovalue_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	code: varchar({ length: 40 }).notNull(),
	value: varchar({ length: 300 }).notNull(),
	examId: uuid("exam_id").notNull(),
}, (table) => [
	index("national_umovalue_exam_id_ef6017a8").using("btree", table.examId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.examId],
			foreignColumns: [nationalUmoexam.id],
			name: "national_umovalue_exam_id_ef6017a8_fk_national_umoexam_id"
		}).onDelete("cascade"),
	unique("umo_value_once").on(table.code, table.examId),
]);

/* Карта состояния УМО (UMO6) — миграция 0015_umo_card.sql ✳ (04.12.2026). */
export const nationalUmocard = pgTable("national_umocard", {
	examId: uuid("exam_id").primaryKey().notNull(),
	blocks: jsonb().notNull(),
	support: jsonb().notNull(),
	main: text().notNull(),
	watch: text().notNull(),
	actions: text().notNull(),
	plan: jsonb().notNull(),
	/* 0016_umo_card_clearance.sql ✳ (04.12.2026) */
	clearanceUntil: date("clearance_until"),
	loadLimit: varchar("load_limit", { length: 200 }).notNull(),
	limitUntil: date("limit_until"),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).notNull(),
	updatedById: uuid("updated_by_id"),
}, (table) => [
	foreignKey({
			columns: [table.examId],
			foreignColumns: [nationalUmoexam.id],
			name: "national_umocard_exam_id_fkey"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.updatedById],
			foreignColumns: [usersUser.id],
			name: "national_umocard_updated_by_id_fkey"
		}).onDelete("set null"),
]);

export const scoreboardScoreboard = pgTable("scoreboard_scoreboard", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedByDefaultAsIdentity({ name: "scoreboard_scoreboard_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	key: varchar({ length: 40 }).notNull(),
	title: varchar({ length: 60 }).notNull(),
	tableNumber: smallint("table_number"),
	rev: integer().notNull(),
	matchLabel: varchar("match_label", { length: 12 }).notNull(),
	roundLabel: varchar("round_label", { length: 16 }).notNull(),
	bestOf: smallint("best_of").notNull(),
	statusLang: varchar("status_lang", { length: 2 }).notNull(),
	statusOverride: varchar("status_override", { length: 24 }),
	visible: boolean().notNull(),
	leftName: varchar("left_name", { length: 40 }).notNull(),
	leftCountry: varchar("left_country", { length: 3 }).notNull(),
	leftGames: smallint("left_games").notNull(),
	leftPoints: smallint("left_points").notNull(),
	rightName: varchar("right_name", { length: 40 }).notNull(),
	rightCountry: varchar("right_country", { length: 3 }).notNull(),
	rightGames: smallint("right_games").notNull(),
	rightPoints: smallint("right_points").notNull(),
	teamLeft: smallint("team_left").notNull(),
	teamRight: smallint("team_right").notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).notNull(),
	tournamentId: uuid("tournament_id"),
	firstServer: varchar("first_server", { length: 6 }).notNull(),
	leftCard: varchar("left_card", { length: 6 }).notNull(),
	leftName2: varchar("left_name2", { length: 40 }).notNull(),
	leftTimeout: boolean("left_timeout").notNull(),
	rightCard: varchar("right_card", { length: 6 }).notNull(),
	rightName2: varchar("right_name2", { length: 40 }).notNull(),
	rightTimeout: boolean("right_timeout").notNull(),
	mode: varchar({ length: 8 }).notNull(),
	teamLeftName: varchar("team_left_name", { length: 24 }).notNull(),
	teamRightName: varchar("team_right_name", { length: 24 }).notNull(),
}, (table) => [
	index("scoreboard__tournam_281334_idx").using("btree", table.tournamentId.asc().nullsLast().op("int2_ops"), table.tableNumber.asc().nullsLast().op("uuid_ops")),
	index("scoreboard_scoreboard_key_967a0378_like").using("btree", table.key.asc().nullsLast().op("varchar_pattern_ops")),
	index("scoreboard_scoreboard_tournament_id_3cd2a2e2").using("btree", table.tournamentId.asc().nullsLast().op("uuid_ops")),
	uniqueIndex("uniq_scoreboard_per_tournament_table").using("btree", table.tournamentId.asc().nullsLast().op("int2_ops"), table.tableNumber.asc().nullsLast().op("int2_ops")).where(sql`((table_number IS NOT NULL) AND (tournament_id IS NOT NULL))`),
	foreignKey({
			columns: [table.tournamentId],
			foreignColumns: [tournamentsTournament.id],
			name: "scoreboard_scoreboar_tournament_id_3cd2a2e2_fk_tournamen"
		}).onDelete("cascade"),
	unique("scoreboard_scoreboard_key_key").on(table.key),
	check("scoreboard_scoreboard_table_number_check", sql`table_number >= 0`),
	check("scoreboard_scoreboard_rev_check", sql`rev >= 0`),
	check("scoreboard_scoreboard_best_of_check", sql`best_of >= 0`),
	check("scoreboard_scoreboard_left_games_check", sql`left_games >= 0`),
	check("scoreboard_scoreboard_left_points_check", sql`left_points >= 0`),
	check("scoreboard_scoreboard_right_games_check", sql`right_games >= 0`),
	check("scoreboard_scoreboard_right_points_check", sql`right_points >= 0`),
	check("scoreboard_scoreboard_team_left_check", sql`team_left >= 0`),
	check("scoreboard_scoreboard_team_right_check", sql`team_right >= 0`),
]);

export const notificationsNotification = pgTable("notifications_notification", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedByDefaultAsIdentity({ name: "notifications_notification_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	type: varchar({ length: 32 }).notNull(),
	title: varchar({ length: 200 }).notNull(),
	body: varchar({ length: 400 }).notNull(),
	matchKind: varchar("match_kind", { length: 10 }).notNull(),
	matchId: integer("match_id"),
	tableNumber: integer("table_number"),
	isRead: boolean("is_read").notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).notNull(),
	tournamentId: uuid("tournament_id"),
	userId: uuid("user_id").notNull(),
}, (table) => [
	index("notificatio_user_id_427e4b_idx").using("btree", table.userId.asc().nullsLast().op("bool_ops"), table.isRead.asc().nullsLast().op("uuid_ops")),
	index("notifications_notification_tournament_id_d7059bc0").using("btree", table.tournamentId.asc().nullsLast().op("uuid_ops")),
	index("notifications_notification_user_id_b5e8c0ff").using("btree", table.userId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.userId],
			foreignColumns: [usersUser.id],
			name: "notifications_notification_user_id_b5e8c0ff_fk_users_user_id"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.tournamentId],
			foreignColumns: [tournamentsTournament.id],
			name: "notifications_notifi_tournament_id_d7059bc0_fk_tournamen"
		}).onDelete("cascade"),
]);

export const tournamentsAuthoritylog = pgTable("tournaments_authoritylog", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedByDefaultAsIdentity({ name: "tournaments_authoritylog_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	action: varchar({ length: 8 }).notNull(),
	at: timestamp({ withTimezone: true, mode: 'string' }).notNull(),
	byId: uuid("by_id"),
	holderId: uuid("holder_id"),
	tournamentId: uuid("tournament_id").notNull(),
}, (table) => [
	index("tournaments_authoritylog_by_id_182cdd50").using("btree", table.byId.asc().nullsLast().op("uuid_ops")),
	index("tournaments_authoritylog_holder_id_3144edc3").using("btree", table.holderId.asc().nullsLast().op("uuid_ops")),
	index("tournaments_authoritylog_tournament_id_c5c1f84a").using("btree", table.tournamentId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.tournamentId],
			foreignColumns: [tournamentsTournament.id],
			name: "tournaments_authorit_tournament_id_c5c1f84a_fk_tournamen"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.holderId],
			foreignColumns: [usersUser.id],
			name: "tournaments_authoritylog_holder_id_3144edc3_fk_users_user_id"
		}).onDelete("set null"),
	foreignKey({
			columns: [table.byId],
			foreignColumns: [usersUser.id],
			name: "tournaments_authoritylog_by_id_182cdd50_fk_users_user_id"
		}).onDelete("set null"),
]);

export const usersRole = pgTable("users_role", {
	id: uuid().primaryKey().notNull(),
	kind: varchar({ length: 32 }).notNull(),
	scope: varchar({ length: 16 }).notNull(),
	scopeId: uuid("scope_id"),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).notNull(),
	grantedById: uuid("granted_by_id"),
	userId: uuid("user_id").notNull(),
	region: varchar({ length: 120 }).notNull(),
	ageGroup: varchar("age_group", { length: 16 }).notNull(),
}, (table) => [
	index("users_role_granted_by_id_9db5f2f6").using("btree", table.grantedById.asc().nullsLast().op("uuid_ops")),
	index("users_role_user_id_cbcc337e").using("btree", table.userId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.userId],
			foreignColumns: [usersUser.id],
			name: "users_role_user_id_cbcc337e_fk_users_user_id"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.grantedById],
			foreignColumns: [usersUser.id],
			name: "users_role_granted_by_id_9db5f2f6_fk_users_user_id"
		}).onDelete("set null"),
	unique("users_role_user_id_kind_scope_scope_id_96f6f2ab_uniq").on(table.kind, table.scope, table.scopeId, table.userId),
]);

export const nextMigrations = pgTable("next_migrations", {
	name: text().primaryKey().notNull(),
	appliedAt: timestamp("applied_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
});

export const tournamentsPublication = pgTable("tournaments_publication", {
	id: uuid().primaryKey().notNull(),
	tournamentId: uuid("tournament_id").notNull(),
	number: integer().notNull(),
	data: jsonb().notNull(),
	note: varchar({ length: 500 }).default('').notNull(),
	publishedById: uuid("published_by_id"),
	publishedAt: timestamp("published_at", { withTimezone: true, mode: 'string' }).notNull(),
}, (table) => [
	index("tournaments_publication_tournament_idx").using("btree", table.tournamentId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.tournamentId],
			foreignColumns: [tournamentsTournament.id],
			name: "tournaments_publication_tournament_id_fkey"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.publishedById],
			foreignColumns: [usersUser.id],
			name: "tournaments_publication_published_by_id_fkey"
		}).onDelete("set null"),
	unique("tournaments_publication_number_uniq").on(table.number, table.tournamentId),
]);

export const usersInvitation = pgTable("users_invitation", {
	id: uuid().primaryKey().notNull(),
	tokenHash: varchar("token_hash", { length: 64 }).notNull(),
	name: varchar({ length: 150 }).notNull(),
	email: varchar({ length: 254 }).default('').notNull(),
	phone: varchar({ length: 20 }).default('').notNull(),
	birthYear: smallint("birth_year"),
	kind: varchar({ length: 32 }).notNull(),
	scope: varchar({ length: 16 }).notNull(),
	scopeId: uuid("scope_id"),
	region: varchar({ length: 120 }).default('').notNull(),
	ageGroup: varchar("age_group", { length: 16 }).default('').notNull(),
	status: varchar({ length: 16 }).default('pending').notNull(),
	createdById: uuid("created_by_id"),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).notNull(),
	expiresAt: timestamp("expires_at", { withTimezone: true, mode: 'string' }).notNull(),
	acceptedById: uuid("accepted_by_id"),
	acceptedAt: timestamp("accepted_at", { withTimezone: true, mode: 'string' }),
}, (table) => [
	index("users_invitation_created_at_idx").using("btree", table.createdAt.desc().nullsFirst().op("timestamptz_ops")),
	foreignKey({
			columns: [table.createdById],
			foreignColumns: [usersUser.id],
			name: "users_invitation_created_by_id_fkey"
		}).onDelete("set null"),
	foreignKey({
			columns: [table.acceptedById],
			foreignColumns: [usersUser.id],
			name: "users_invitation_accepted_by_id_fkey"
		}).onDelete("set null"),
	unique("users_invitation_token_hash_key").on(table.tokenHash),
	check("users_invitation_status_check", sql`(status)::text = ANY ((ARRAY['pending'::character varying, 'accepted'::character varying, 'declined'::character varying, 'revoked'::character varying])::text[])`),
]);

export const auditEntry = pgTable("audit_entry", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedByDefaultAsIdentity({ name: "audit_entry_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	actorId: uuid("actor_id"),
	actorName: varchar("actor_name", { length: 150 }).default('').notNull(),
	actorRole: varchar("actor_role", { length: 32 }).default('').notNull(),
	action: varchar({ length: 48 }).notNull(),
	category: varchar({ length: 16 }).notNull(),
	objectType: varchar("object_type", { length: 24 }).default('').notNull(),
	objectId: varchar("object_id", { length: 64 }).default('').notNull(),
	objectLabel: varchar("object_label", { length: 300 }).default('').notNull(),
	subjectId: uuid("subject_id"),
	details: jsonb().default([]).notNull(),
}, (table) => [
	index("audit_entry_actor_idx").using("btree", table.actorId.asc().nullsLast().op("uuid_ops")),
	index("audit_entry_category_idx").using("btree", table.category.asc().nullsLast().op("text_ops"), table.createdAt.desc().nullsFirst().op("text_ops")),
	index("audit_entry_created_at_idx").using("btree", table.createdAt.desc().nullsFirst().op("timestamptz_ops"), table.id.desc().nullsFirst().op("timestamptz_ops")),
	index("audit_entry_subject_idx").using("btree", table.subjectId.asc().nullsLast().op("uuid_ops")),
]);

export const siteNews = pgTable("site_news", {
	id: uuid().primaryKey().notNull(),
	slug: varchar({ length: 255 }).notNull(),
	title: varchar({ length: 300 }).notNull(),
	lead: varchar({ length: 1000 }).default('').notNull(),
	body: text().default('').notNull(),
	cover: varchar({ length: 500 }).default('').notNull(),
	lang: varchar({ length: 2 }).default('ru').notNull(),
	publishedOn: date("published_on").notNull(),
	isPublished: boolean("is_published").default(false).notNull(),
	authorId: uuid("author_id"),
	authorName: varchar("author_name", { length: 150 }).default('').notNull(),
	source: varchar({ length: 16 }).default('').notNull(),
	sourceId: integer("source_id"),
	readers: integer().default(0).notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	storyId: uuid("story_id").defaultRandom().notNull(),
}, (table) => [
	uniqueIndex("site_news_story_lang_idx").using("btree", table.storyId.asc().nullsLast().op("uuid_ops"), table.lang.asc().nullsLast().op("text_ops")),
	index("site_news_feed_idx").using("btree", table.isPublished.asc().nullsLast().op("bool_ops"), table.publishedOn.desc().nullsFirst().op("date_ops"), table.createdAt.desc().nullsFirst().op("timestamptz_ops")),
	uniqueIndex("site_news_source_idx").using("btree", table.source.asc().nullsLast().op("text_ops"), table.sourceId.asc().nullsLast().op("int4_ops")).where(sql`((source)::text <> ''::text)`),
	foreignKey({
			columns: [table.authorId],
			foreignColumns: [usersUser.id],
			name: "site_news_author_id_fkey"
		}).onDelete("set null"),
	unique("site_news_slug_key").on(table.slug),
	check("site_news_lang_check", sql`(lang)::text = ANY ((ARRAY['ru'::character varying, 'kz'::character varying, 'en'::character varying])::text[])`),
]);

// Итоги сезона Лиги ✳ (0009_league_season_close.sql, LEAGUE.md «Итоги сезона»).
export const leagueSeasonresult = pgTable("league_seasonresult", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedByDefaultAsIdentity({ name: "league_seasonresult_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	seasonId: uuid("season_id").notNull(),
	divisionId: uuid("division_id").notNull(),
	teamId: uuid("team_id").notNull(),
	place: smallint().notNull(),
	points: smallint().notNull(),
	played: smallint().notNull(),
	movement: varchar({ length: 4 }).notNull(),
	nextLevel: smallint("next_level").notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("league_seasonresult_season_idx").using("btree", table.seasonId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.seasonId],
			foreignColumns: [leagueLeagueseason.id],
			name: "league_seasonresult_season_id_fkey"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.divisionId],
			foreignColumns: [leagueLeaguedivision.id],
			name: "league_seasonresult_division_id_fkey"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.teamId],
			foreignColumns: [leagueTeam.id],
			name: "league_seasonresult_team_id_fkey"
		}).onDelete("cascade"),
	unique("league_seasonresult_team_uniq").on(table.teamId),
	check("league_seasonresult_place_check", sql`place >= 1`),
	check("league_seasonresult_movement_check", sql`(movement)::text = ANY ((ARRAY['up'::character varying, 'down'::character varying, 'stay'::character varying])::text[])`),
	check("league_seasonresult_next_level_check", sql`next_level >= 1`),
]);

// Документы судьи на проверке ✳ (0012_referee_documents.sql, REFEREES.md).
export const refereeDocument = pgTable("referee_document", {
	id: uuid().primaryKey().notNull(),
	userId: uuid("user_id").notNull(),
	kind: varchar({ length: 24 }).notNull(),
	title: varchar({ length: 300 }).notNull(),
	eventDate: date("event_date"),
	category: varchar({ length: 24 }),
	outsideRegion: boolean("outside_region").default(false).notNull(),
	file: varchar({ length: 300 }).notNull(),
	status: varchar({ length: 12 }).default('draft').notNull(),
	points: numeric({ precision: 5, scale:  2 }),
	reason: varchar({ length: 1000 }).default('').notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	submittedAt: timestamp("submitted_at", { withTimezone: true, mode: 'string' }),
	decidedAt: timestamp("decided_at", { withTimezone: true, mode: 'string' }),
	decidedById: uuid("decided_by_id"),
}, (table) => [
	index("referee_document_user_idx").using("btree", table.userId.asc().nullsLast().op("uuid_ops"), table.createdAt.desc().nullsFirst().op("timestamptz_ops")),
	index("referee_document_status_idx").using("btree", table.status.asc().nullsLast().op("text_ops"), table.submittedAt.desc().nullsFirst().op("timestamptz_ops")),
	foreignKey({
			columns: [table.userId],
			foreignColumns: [usersUser.id],
			name: "referee_document_user_id_fkey"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.decidedById],
			foreignColumns: [usersUser.id],
			name: "referee_document_decided_by_id_fkey"
		}).onDelete("set null"),
	check("referee_document_status_check", sql`(status)::text = ANY ((ARRAY['draft'::character varying, 'submitted'::character varying, 'accepted'::character varying, 'rejected'::character varying])::text[])`),
]);

// ✳ (30.11.2026) Миграция 0011_role_cabinets.sql — дописано руками (полный `drizzle-kit pull` не гоняем).
export const clubsCoachteam = pgTable("clubs_coachteam", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedByDefaultAsIdentity({ name: "clubs_coachteam_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	roleId: uuid("role_id").notNull(),
	teamId: uuid("team_id").notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("clubs_coachteam_team_idx").using("btree", table.teamId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.roleId],
			foreignColumns: [usersRole.id],
			name: "clubs_coachteam_role_id_fkey"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.teamId],
			foreignColumns: [leagueTeam.id],
			name: "clubs_coachteam_team_id_fkey"
		}).onDelete("cascade"),
	unique("clubs_coachteam_role_team_key").on(table.roleId, table.teamId),
]);

export const legalTemplateversion = pgTable("legal_templateversion", {
	id: uuid().primaryKey().notNull(),
	kind: varchar({ length: 32 }).notNull(),
	file: varchar({ length: 255 }).notNull(),
	originalName: varchar("original_name", { length: 255 }).default('').notNull(),
	uploadedById: uuid("uploaded_by_id"),
	uploadedAt: timestamp("uploaded_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("legal_templateversion_kind_idx").using("btree", table.kind.asc().nullsLast().op("text_ops"), table.uploadedAt.desc().nullsFirst().op("timestamptz_ops")),
	foreignKey({
			columns: [table.uploadedById],
			foreignColumns: [usersUser.id],
			name: "legal_templateversion_uploaded_by_id_fkey"
		}).onDelete("set null"),
]);

// ✳ (03.12.2026) Миграция 0014_site_content.sql — контент сайта (SITE.md). Дописано руками.
export const siteBanner = pgTable("site_banner", {
	id: uuid().primaryKey().notNull(),
	title: varchar({ length: 300 }).notNull(),
	description: varchar({ length: 1000 }).default('').notNull(),
	image: varchar({ length: 500 }).default('').notNull(),
	linkUrl: varchar("link_url", { length: 500 }).default('').notNull(),
	linkLabel: varchar("link_label", { length: 100 }).default('').notNull(),
	position: integer().default(0).notNull(),
	isPublished: boolean("is_published").default(false).notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	// Видео в первом экране ✳ (24.12.2026, миграция 0028): ролик YouTube или .mp4; пусто — снимок.
	videoUrl: varchar("video_url", { length: 500 }).default('').notNull(),
});

export const siteLeader = pgTable("site_leader", {
	id: uuid().primaryKey().notNull(),
	lastName: varchar("last_name", { length: 100 }).notNull(),
	firstName: varchar("first_name", { length: 150 }).default('').notNull(),
	position: varchar({ length: 200 }).default('').notNull(),
	bio: text().default('').notNull(),
	photo: varchar({ length: 500 }).default('').notNull(),
	sort: integer().default(0).notNull(),
	isPublished: boolean("is_published").default(false).notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
});

// Тренеры на сайте ✳ (31.12.2026, миграция 0046).
export const siteCoach = pgTable("site_coach", {
	id: uuid().primaryKey().notNull(),
	lastName: varchar("last_name", { length: 100 }).notNull(),
	firstName: varchar("first_name", { length: 150 }).default('').notNull(),
	position: varchar({ length: 200 }).default('').notNull(),
	photo: varchar({ length: 500 }).default('').notNull(),
	sort: integer().default(0).notNull(),
	isPublished: boolean("is_published").default(false).notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
});

export const siteDocument = pgTable("site_document", {
	id: uuid().primaryKey().notNull(),
	title: varchar({ length: 500 }).notNull(),
	category: varchar({ length: 24 }).default('other').notNull(),
	year: integer(),
	publishedOn: date("published_on").notNull(),
	file: varchar({ length: 500 }).default('').notNull(),
	fileName: varchar("file_name", { length: 255 }).default('').notNull(),
	fileSize: integer("file_size").default(0).notNull(),
	isPublished: boolean("is_published").default(false).notNull(),
	source: varchar({ length: 16 }).default('').notNull(),
	sourceId: integer("source_id"),
	sort: integer().default(0).notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	uniqueIndex("site_document_source_idx").using("btree", table.source.asc().nullsLast().op("text_ops"), table.sourceId.asc().nullsLast().op("int4_ops")).where(sql`((source)::text <> ''::text)`),
	check("site_document_category_check", sql`(category)::text = ANY ((ARRAY['charter'::character varying, 'regulations'::character varying, 'competition_rules'::character varying, 'protocols'::character varying, 'antidoping'::character varying, 'accreditation'::character varying, 'methodical'::character varying, 'other'::character varying])::text[])`),
]);

export const siteComment = pgTable("site_comment", {
	id: uuid().primaryKey().notNull(),
	objectType: varchar("object_type", { length: 16 }).notNull(),
	objectId: uuid("object_id").notNull(),
	parentId: uuid("parent_id"),
	authorId: uuid("author_id"),
	authorName: varchar("author_name", { length: 200 }).default('').notNull(),
	body: text().notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("site_comment_object_idx").using("btree", table.objectType.asc().nullsLast().op("text_ops"), table.objectId.asc().nullsLast().op("uuid_ops"), table.createdAt.asc().nullsLast().op("timestamptz_ops")),
	foreignKey({ columns: [table.parentId], foreignColumns: [table.id], name: "site_comment_parent_id_fkey" }).onDelete("cascade"),
	foreignKey({ columns: [table.authorId], foreignColumns: [usersUser.id], name: "site_comment_author_id_fkey" }).onDelete("set null"),
	check("site_comment_type_check", sql`(object_type)::text = ANY ((ARRAY['news'::character varying, 'document'::character varying])::text[])`),
]);

export const siteDocumentVersion = pgTable("site_document_version", {
	id: uuid().primaryKey().notNull(),
	documentId: uuid("document_id").notNull(),
	file: varchar({ length: 500 }).notNull(),
	fileName: varchar("file_name", { length: 255 }).default('').notNull(),
	fileSize: integer("file_size").default(0).notNull(),
	replacedAt: timestamp("replaced_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	replacedById: uuid("replaced_by_id"),
}, (table) => [
	index("site_document_version_doc_idx").using("btree", table.documentId.asc().nullsLast().op("uuid_ops"), table.replacedAt.desc().nullsFirst().op("timestamptz_ops")),
	foreignKey({ columns: [table.documentId], foreignColumns: [siteDocument.id], name: "site_document_version_document_id_fkey" }).onDelete("cascade"),
	foreignKey({ columns: [table.replacedById], foreignColumns: [usersUser.id], name: "site_document_version_replaced_by_id_fkey" }).onDelete("set null"),
]);

export const siteAlbum = pgTable("site_album", {
	id: uuid().primaryKey().notNull(),
	slug: varchar({ length: 255 }).notNull(),
	title: varchar({ length: 500 }).notNull(),
	description: text().default('').notNull(),
	eventOn: date("event_on").notNull(),
	cover: varchar({ length: 500 }).default('').notNull(),
	tournamentId: uuid("tournament_id"),
	isPublished: boolean("is_published").default(false).notNull(),
	source: varchar({ length: 16 }).default('').notNull(),
	sourceId: integer("source_id"),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	uniqueIndex("site_album_source_idx").using("btree", table.source.asc().nullsLast().op("text_ops"), table.sourceId.asc().nullsLast().op("int4_ops")).where(sql`((source)::text <> ''::text)`),
	foreignKey({ columns: [table.tournamentId], foreignColumns: [tournamentsTournament.id], name: "site_album_tournament_id_fkey" }).onDelete("set null"),
	unique("site_album_slug_key").on(table.slug),
]);

export const sitePhoto = pgTable("site_photo", {
	id: uuid().primaryKey().notNull(),
	albumId: uuid("album_id").notNull(),
	image: varchar({ length: 500 }).notNull(),
	caption: varchar({ length: 500 }).default('').notNull(),
	downloadable: boolean().default(false).notNull(),
	sort: integer().default(0).notNull(),
	sourceId: integer("source_id"),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("site_photo_album_idx").using("btree", table.albumId.asc().nullsLast().op("uuid_ops"), table.sort.asc().nullsLast().op("int4_ops")),
	foreignKey({ columns: [table.albumId], foreignColumns: [siteAlbum.id], name: "site_photo_album_id_fkey" }).onDelete("cascade"),
]);

export const siteVideo = pgTable("site_video", {
	id: uuid().primaryKey().notNull(),
	title: varchar({ length: 500 }).notNull(),
	youtubeId: varchar("youtube_id", { length: 32 }).notNull(),
	publishedOn: date("published_on").notNull(),
	isLive: boolean("is_live").default(false).notNull(),
	tournamentId: uuid("tournament_id"),
	isPublished: boolean("is_published").default(false).notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	foreignKey({ columns: [table.tournamentId], foreignColumns: [tournamentsTournament.id], name: "site_video_tournament_id_fkey" }).onDelete("set null"),
]);

export const sitePartner = pgTable("site_partner", {
	id: uuid().primaryKey().notNull(),
	name: varchar({ length: 200 }).notNull(),
	category: varchar({ length: 16 }).default('official').notNull(),
	logo: varchar({ length: 500 }).default('').notNull(),
	description: varchar({ length: 1000 }).default('').notNull(),
	url: varchar({ length: 500 }).default('').notNull(),
	sort: integer().default(0).notNull(),
	isPublished: boolean("is_published").default(false).notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	check("site_partner_category_check", sql`(category)::text = ANY ((ARRAY['general'::character varying, 'official'::character varying, 'sponsor'::character varying, 'media'::character varying, 'organizational'::character varying, 'cooperation'::character varying])::text[])`),
]);

export const siteTournamentCategory = pgTable("site_tournament_category", {
	tournamentId: uuid("tournament_id").primaryKey().notNull(),
	category: varchar({ length: 16 }).notNull(),
}, (table) => [
	foreignKey({ columns: [table.tournamentId], foreignColumns: [tournamentsTournament.id], name: "site_tournament_category_tournament_id_fkey" }).onDelete("cascade"),
	check("site_tournament_category_check", sql`(category)::text = ANY ((ARRAY['championship'::character varying, 'cup'::character varying, 'top12'::character varying, 'youth'::character varying, 'international'::character varying, 'camp'::character varying, 'other'::character varying])::text[])`),
]);

export const siteEvent = pgTable("site_event", {
	id: uuid().primaryKey().notNull(),
	title: varchar({ length: 500 }).notNull(),
	startsOn: date("starts_on").notNull(),
	endsOn: date("ends_on"),
	place: varchar({ length: 200 }).default('').notNull(),
	region: varchar({ length: 100 }).default('').notNull(),
	category: varchar({ length: 16 }).default('international').notNull(),
	url: varchar({ length: 500 }).default('').notNull(),
	description: text().default('').notNull(),
	isPublished: boolean("is_published").default(false).notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("site_event_starts_idx").using("btree", table.isPublished.asc().nullsLast().op("bool_ops"), table.startsOn.asc().nullsLast().op("date_ops")),
	check("site_event_category_check", sql`(category)::text = ANY ((ARRAY['championship'::character varying, 'cup'::character varying, 'top12'::character varying, 'youth'::character varying, 'international'::character varying, 'camp'::character varying, 'other'::character varying])::text[])`),
]);

export const siteSetting = pgTable("site_setting", {
	key: varchar({ length: 64 }).primaryKey().notNull(),
	value: jsonb().default({}).notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
});

export const siteFeedback = pgTable("site_feedback", {
	id: uuid().primaryKey().notNull(),
	name: varchar({ length: 150 }).notNull(),
	email: varchar({ length: 254 }).default('').notNull(),
	phone: varchar({ length: 32 }).default('').notNull(),
	message: text().notNull(),
	ip: varchar({ length: 64 }).default('').notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	handledAt: timestamp("handled_at", { withTimezone: true, mode: 'string' }),
	handledById: uuid("handled_by_id"),
}, (table) => [
	index("site_feedback_created_idx").using("btree", table.createdAt.desc().nullsFirst().op("timestamptz_ops")),
	foreignKey({ columns: [table.handledById], foreignColumns: [usersUser.id], name: "site_feedback_handled_by_id_fkey" }).onDelete("set null"),
]);

// Аттестация судей ✳ (0018_referee_attestation.sql, REFEREES.md «Аттестация»).
export const attestationSettings = pgTable("attestation_settings", {
	id: smallint().primaryKey().default(1).notNull(),
	validityMonths: smallint("validity_months").default(12).notNull(),
	passScore: smallint("pass_score").default(17).notNull(),
	attempts: smallint().default(2).notNull(),
	minutes: smallint().default(40).notNull(),
	remindDays: smallint("remind_days").default(30).notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	updatedById: uuid("updated_by_id"),
}, (table) => [
	foreignKey({ columns: [table.updatedById], foreignColumns: [usersUser.id], name: "attestation_settings_updated_by_id_fkey" }).onDelete("set null"),
]);

export const attestationTopic = pgTable("attestation_topic", {
	id: uuid().primaryKey().notNull(),
	title: varchar({ length: 200 }).notNull(),
	quota: smallint().default(0).notNull(),
	sort: smallint().default(0).notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
});

export const attestationQuestion = pgTable("attestation_question", {
	id: uuid().primaryKey().notNull(),
	topicId: uuid("topic_id").notNull(),
	text: varchar({ length: 2000 }).notNull(),
	options: jsonb().$type<string[]>().notNull(),
	correct: smallint().notNull(),
	explanation: varchar({ length: 2000 }).default('').notNull(),
	image: varchar({ length: 300 }).default('').notNull(),
	optionImages: jsonb("option_images").$type<string[]>().default([]).notNull(),
	active: boolean().default(true).notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	createdById: uuid("created_by_id"),
}, (table) => [
	index("attestation_question_topic_idx").using("btree", table.topicId.asc().nullsLast().op("uuid_ops")),
	foreignKey({ columns: [table.topicId], foreignColumns: [attestationTopic.id], name: "attestation_question_topic_id_fkey" }).onDelete("cascade"),
	foreignKey({ columns: [table.createdById], foreignColumns: [usersUser.id], name: "attestation_question_created_by_id_fkey" }).onDelete("set null"),
]);

export const attestationAttempt = pgTable("attestation_attempt", {
	id: uuid().primaryKey().notNull(),
	userId: uuid("user_id").notNull(),
	status: varchar({ length: 12 }).default('in_progress').notNull(),
	startedAt: timestamp("started_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	deadline: timestamp({ withTimezone: true, mode: 'string' }).notNull(),
	finishedAt: timestamp("finished_at", { withTimezone: true, mode: 'string' }),
	questionIds: jsonb("question_ids").$type<string[]>().notNull(),
	answers: jsonb().$type<Record<string, number>>().default({}).notNull(),
	score: smallint(),
	total: smallint().notNull(),
	passScore: smallint("pass_score").notNull(),
}, (table) => [
	index("attestation_attempt_user_idx").using("btree", table.userId.asc().nullsLast().op("uuid_ops"), table.startedAt.desc().nullsFirst().op("timestamptz_ops")),
	foreignKey({ columns: [table.userId], foreignColumns: [usersUser.id], name: "attestation_attempt_user_id_fkey" }).onDelete("cascade"),
]);

export const attestationGrant = pgTable("attestation_grant", {
	id: uuid().primaryKey().notNull(),
	userId: uuid("user_id").notNull(),
	grantedById: uuid("granted_by_id"),
	note: varchar({ length: 300 }).default('').notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("attestation_grant_user_idx").using("btree", table.userId.asc().nullsLast().op("uuid_ops"), table.createdAt.desc().nullsFirst().op("timestamptz_ops")),
	foreignKey({ columns: [table.userId], foreignColumns: [usersUser.id], name: "attestation_grant_user_id_fkey" }).onDelete("cascade"),
	foreignKey({ columns: [table.grantedById], foreignColumns: [usersUser.id], name: "attestation_grant_granted_by_id_fkey" }).onDelete("set null"),
]);

// Годовой взнос спортсмена ✳ (08.12.2026; миграция 0020, FEES.md): строка на год и платёж спортсмена за год.
export const feeKind = pgTable("fee_kind", {
	id: uuid().primaryKey().notNull(),
	year: smallint().notNull(),
	amount: numeric({ precision: 12, scale: 2 }).default('0').notNull(),
	basisTitle: varchar("basis_title", { length: 300 }).default('').notNull(),
	basisNumber: varchar("basis_number", { length: 100 }).default('').notNull(),
	basisFile: varchar("basis_file", { length: 300 }).default('').notNull(),
	validFrom: date("valid_from"),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	unique("fee_kind_year_key").on(table.year),
]);

export const feePayment = pgTable("fee_payment", {
	id: uuid().primaryKey().notNull(),
	kindId: uuid("kind_id").notNull(),
	payerUserId: uuid("payer_user_id").notNull(),
	status: varchar({ length: 8 }).notNull(),
	method: varchar({ length: 8 }).default('').notNull(),
	amount: numeric({ precision: 12, scale: 2 }).notNull(),
	paidOn: date("paid_on"),
	receiptFile: varchar("receipt_file", { length: 300 }).default('').notNull(),
	receiptUploadedAt: timestamp("receipt_uploaded_at", { withTimezone: true, mode: 'string' }),
	note: varchar({ length: 500 }).default('').notNull(),
	reason: varchar({ length: 500 }).default('').notNull(),
	decidedById: uuid("decided_by_id"),
	decidedAt: timestamp("decided_at", { withTimezone: true, mode: 'string' }),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("fee_payment_status_idx").using("btree", table.status.asc().nullsLast().op("text_ops")),
	unique("fee_payment_kind_id_payer_user_id_key").on(table.kindId, table.payerUserId),
	foreignKey({ columns: [table.kindId], foreignColumns: [feeKind.id], name: "fee_payment_kind_id_fkey" }).onDelete("cascade"),
	foreignKey({ columns: [table.payerUserId], foreignColumns: [usersUser.id], name: "fee_payment_payer_user_id_fkey" }).onDelete("cascade"),
	foreignKey({ columns: [table.decidedById], foreignColumns: [usersUser.id], name: "fee_payment_decided_by_id_fkey" }).onDelete("set null"),
]);

// Документы к заявке ✳ (09.12.2026; миграция 0022, ADMISSION.md «Документы к заявке»): файлы у каждого спортсмена заявки.
export const tournamentsApplicationdocument = pgTable("tournaments_applicationdocument", {
	id: uuid().primaryKey().notNull(),
	tournamentId: uuid("tournament_id").notNull(),
	applicantId: uuid("applicant_id").notNull(),
	athleteId: uuid("athlete_id").notNull(),
	name: varchar({ length: 300 }).notNull(),
	file: varchar({ length: 300 }).notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("tournaments_applicationdocument_idx").using("btree", table.tournamentId.asc().nullsLast().op("uuid_ops"), table.applicantId.asc().nullsLast().op("uuid_ops")),
	foreignKey({ columns: [table.tournamentId], foreignColumns: [tournamentsTournament.id], name: "tournaments_applicationdocument_tournament_id_fkey" }).onDelete("cascade"),
	foreignKey({ columns: [table.applicantId], foreignColumns: [usersUser.id], name: "tournaments_applicationdocument_applicant_id_fkey" }).onDelete("cascade"),
	foreignKey({ columns: [table.athleteId], foreignColumns: [usersUser.id], name: "tournaments_applicationdocument_athlete_id_fkey" }).onDelete("cascade"),
]);

// Регистрация спортсмена с документом ✳ (20.12.2026; миграция 0027, ACCESS.md «Регистрация спортсмена»).
export const playerRegistration = pgTable("player_registration", {
	userId: uuid("user_id").primaryKey().notNull(),
	birthDate: date("birth_date").notNull(),
	sex: varchar({ length: 1 }).notNull(),
	region: varchar({ length: 120 }).notNull(),
	identityFile: varchar("identity_file", { length: 300 }).notNull(),
	status: varchar({ length: 12 }).default('pending').notNull(),
	comment: varchar({ length: 1000 }).default('').notNull(),
	consentAt: timestamp("consent_at", { withTimezone: true, mode: 'string' }).notNull(),
	truthConfirmedAt: timestamp("truth_confirmed_at", { withTimezone: true, mode: 'string' }).notNull(),
	submittedAt: timestamp("submitted_at", { withTimezone: true, mode: 'string' }).notNull(),
	decidedAt: timestamp("decided_at", { withTimezone: true, mode: 'string' }),
	decidedById: uuid("decided_by_id"),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("player_registration_status_idx").using("btree", table.status.asc().nullsLast().op("text_ops"), table.submittedAt.asc().nullsLast().op("timestamptz_ops")),
	foreignKey({ columns: [table.userId], foreignColumns: [usersUser.id], name: "player_registration_user_id_fkey" }).onDelete("cascade"),
	foreignKey({ columns: [table.decidedById], foreignColumns: [usersUser.id], name: "player_registration_decided_by_id_fkey" }).onDelete("set null"),
	check("player_registration_sex_check", sql`(sex)::text = ANY ((ARRAY['m'::character varying, 'f'::character varying])::text[])`),
	check("player_registration_status_check", sql`(status)::text = ANY ((ARRAY['pending'::character varying, 'changes'::character varying, 'confirmed'::character varying])::text[])`),
]);

// Заявка команды и роли Лиги ✳ (29.12.2026; миграция 0037, LEAGUE.md «Заявка команды», «Роли Лиги»).
export const leagueOfficial = pgTable("league_official", {
	id: uuid().primaryKey().notNull(),
	teamId: uuid("team_id").notNull(),
	name: varchar({ length: 150 }).notNull(),
	position: varchar({ length: 16 }).notNull(),
	phone: varchar({ length: 32 }).default('').notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("league_official_team_idx").using("btree", table.teamId.asc().nullsLast().op("uuid_ops")),
	foreignKey({ columns: [table.teamId], foreignColumns: [leagueTeam.id], name: "league_official_team_id_fkey" }).onDelete("cascade"),
]);

export const leaguePlayer = pgTable("league_player", {
	userId: uuid("user_id").primaryKey().notNull(),
	birthDate: date("birth_date").notNull(),
	sex: varchar({ length: 1 }).notNull(),
	region: varchar({ length: 120 }).notNull(),
	rank: varchar({ length: 40 }).default('').notNull(),
	status: varchar({ length: 10 }).default('pending').notNull(),
	comment: varchar({ length: 500 }).default('').notNull(),
	createdById: uuid("created_by_id"),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	decidedById: uuid("decided_by_id"),
	decidedAt: timestamp("decided_at", { withTimezone: true, mode: 'string' }),
}, (table) => [
	foreignKey({ columns: [table.userId], foreignColumns: [usersUser.id], name: "league_player_user_id_fkey" }).onDelete("cascade"),
]);

export const leagueToursquad = pgTable("league_toursquad", {
	tourId: uuid("tour_id").notNull(),
	teamId: uuid("team_id").notNull(),
	userId: uuid("user_id").notNull(),
}, (table) => [
	primaryKey({ columns: [table.tourId, table.teamId, table.userId], name: "league_toursquad_pkey" }),
	index("league_toursquad_team_idx").using("btree", table.teamId.asc().nullsLast().op("uuid_ops")),
	foreignKey({ columns: [table.tourId], foreignColumns: [leagueLeaguetour.id], name: "league_toursquad_tour_id_fkey" }).onDelete("cascade"),
	foreignKey({ columns: [table.teamId], foreignColumns: [leagueTeam.id], name: "league_toursquad_team_id_fkey" }).onDelete("cascade"),
]);

export const leagueTransfer = pgTable("league_transfer", {
	id: uuid().primaryKey().notNull(),
	teamId: uuid("team_id").notNull(),
	fromId: uuid("from_id"),
	toId: uuid("to_id").notNull(),
	status: varchar({ length: 10 }).default('pending').notNull(),
	comment: varchar({ length: 500 }).default('').notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	decidedById: uuid("decided_by_id"),
	decidedAt: timestamp("decided_at", { withTimezone: true, mode: 'string' }),
}, (table) => [
	uniqueIndex("league_transfer_pending_uniq").on(table.teamId).where(sql`status = 'pending'`),
	foreignKey({ columns: [table.teamId], foreignColumns: [leagueTeam.id], name: "league_transfer_team_id_fkey" }).onDelete("cascade"),
	foreignKey({ columns: [table.toId], foreignColumns: [usersUser.id], name: "league_transfer_to_id_fkey" }).onDelete("cascade"),
]);
