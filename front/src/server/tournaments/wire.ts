import 'server-only';

import { and, count, eq, inArray } from 'drizzle-orm';

import type { Exec } from '../db/client';
import {
  clubsClub, nationalNationalteammember as squad, ratingRatingprofile as profiles, tournamentsTournament as tournaments, tournamentsTournamentparticipant as participants,
  tournamentsTournamenttemplate as templates, usersRole, usersUser,
} from '../db/schema';
import type { User } from '../auth/session';
import { isoDateTime } from '../http/drf';
import { fileUrl } from '../files/storage';
import { serializeUsers } from '../users/service';
import { actingKinds, brigadeOpenPositions, kindsOf, playersOpen, refereesOpen, REPRESENTATIVE_KEY, type Tournament } from './admission';
import { familiesOf, mainId } from './events';
import { entriesOf, sideUsers } from './sides';
import { sideRating, type Discipline } from '@/shared/lib/side';
import { accessOf, changesBetween, latestOf, overlay, snapshotOf, type Snapshot, viewerOf } from './publication';

/* Форма турнира в ответах — как `TournamentSerializer` и `ParticipantSerializer` ✳ (перенос
   back/tournaments/serializers.py, 29.11.2026). Счётчики и «записан ли я» — одним запросом на список.
   ✳ (30.11.2026) Публикация: правящему сведения — живые, остальным — из последней публикации
   (`publication.ts`); `publication` — номер и дата последней версии (null — черновик), `has_unpublished_changes`
   и `can_publish` — только правящему. */

export async function serializeTournaments(x: Exec, live: Tournament[], request: Request, user: User | null) {
  if (!live.length) return [];
  const [access, latest] = await Promise.all([accessOf(x, viewerOf(request, user)), latestOf(x, live.map((t) => t.id))]);
  const rows = live.map((t) => {
    const p = latest.get(t.id);
    return access.edits(t) || !p ? t : overlay(t, p.data as Snapshot);
  });
  const ids = rows.map((t) => t.id);
  const families = await familiesOf(x, live);
  const familyIds = [...new Set([...families.values()].filter((f) => f.length > 1).flat().map((f) => f.id))];
  const published = familyIds.length ? await latestOf(x, familyIds) : latest;
  const [counts, creators, clubs, tpls, mine, acting, represents] = await Promise.all([
    x.select({ id: participants.tournamentId, n: count() }).from(participants).where(inArray(participants.tournamentId, ids)).groupBy(participants.tournamentId),
    x.select().from(usersUser).where(inArray(usersUser.id, [...new Set(rows.map((t) => t.createdById))])),
    x.select({ id: clubsClub.id, name: clubsClub.name }).from(clubsClub).where(inArray(clubsClub.id, rows.map((t) => t.clubId).filter((c): c is string => !!c).concat(['00000000-0000-0000-0000-000000000000']))),
    x.select().from(templates).where(inArray(templates.id, rows.map((t) => t.templateId).filter((v): v is number => v !== null).concat([-1]))),
    user ? entriesOf(x, user.id) : Promise.resolve([]),
    actingKinds(x, user),
    user ? x.select({ id: usersRole.scopeId }).from(usersRole).where(and(eq(usersRole.userId, user.id), eq(usersRole.kind, REPRESENTATIVE_KEY))) : Promise.resolve([]),
  ]);
  const n = new Map(counts.map((c) => [c.id, c.n]));
  const creator = new Map((await serializeUsers(creators, request)).map((u) => [u.id, u]));
  const club = new Map(clubs.map((c) => [c.id, c.name]));
  const tpl = new Map(tpls.map((t) => [t.id, t]));
  const joined = new Set(mine.map((m) => m.tournamentId));
  /** От чьего имени этот человек заявит в разряд `e` турнира. */
  const applyAs = (e: Tournament) => kindsOf(e).filter((k) => (k === REPRESENTATIVE_KEY ? represents.some((r) => r.id === mainId(e)) : acting.includes(k)));
  return rows.map((t, i) => {
    const participantCount = n.get(t.id) ?? 0;
    const template = t.templateId !== null ? tpl.get(t.templateId) : undefined;
    const p = latest.get(t.id);
    const editor = access.edits(live[i]);
    return {
      id: t.id,
      name: t.name,
      description: t.description,
      join_token: t.joinToken,
      created_by: creator.get(t.createdById) ?? null,
      created_at: isoDateTime(t.createdAt),
      starts_at: isoDateTime(t.startsAt),
      participant_count: participantCount,
      status: t.status,
      club_id: t.clubId,
      club_name: t.clubId ? club.get(t.clubId) ?? null : null,
      format: t.format,
      group_size: t.groupSize,
      pool_count: t.poolCount,
      draw_places: t.drawPlaces,
      draw_pot: t.drawPot,
      pool_advance: t.poolAdvance,
      final_format: t.finalFormat,
      lower_final: t.lowerFinal,
      play_places: t.playPlaces,
      no_third_place_match: t.noThirdPlaceMatch,
      schedule_draft: editor && t.status === 'open' && t.scheduleStatus === 'draft',
      is_registered: joined.has(t.id),
      referee_recruitment_open: t.refereeRecruitmentOpen,
      referee_recruitment_until: t.refereeRecruitmentUntil,
      referee_recruitment_active: refereesOpen(t),
      no_table_referees: t.noTableReferees,
      brigade_recruitment_positions: t.brigadeRecruitmentPositions ?? [],
      brigade_recruitment_until: t.brigadeRecruitmentUntil,
      brigade_recruitment_active: brigadeOpenPositions(t),
      player_recruitment_open: t.playerRecruitmentOpen,
      player_recruitment_until: t.playerRecruitmentUntil,
      player_recruitment_active: playersOpen(t),
      ends_at: t.endsAt,
      region: t.region,
      city: t.city,
      venue: t.venue,
      age_min: t.ageMin,
      age_max: t.ageMax,
      level: t.level,
      division: t.division,
      discipline: t.discipline,
      // Разряды турнира ✳ (30.12.2026): по порядку, со своим состоянием; неопубликованный — только федерации.
      events: families.get(mainId(t))!.filter((e) => e.id === t.id || published.has(e.id) || access.seesDrafts(e)).map((e) => ({
        id: e.id, discipline: e.discipline, sex: e.sex, status: e.status,
        changed: access.edits(e) && (!published.has(e.id) || changesBetween(published.get(e.id)!.data as Snapshot, snapshotOf(e)).length > 0),
      })),
      games_to_win: t.gamesToWin,
      is_rating: t.isRating,
      template: template ? { code: template.code, name: template.name } : null,
      category: t.category,
      applicant_kinds: kindsOf(t),
      participant_limit: t.participantLimit,
      region_quota: t.regionQuota,
      annual_fee_required: t.annualFeeRequired,
      documents_required: t.documentsRequired,
      can_apply_as: applyAs(t),
      // По всем разрядам турнира ✳ (30.12.2026): одиночный заявляет спортсмен, пары и команды — тренер.
      event_applicant_kinds: [...new Set(families.get(mainId(t))!.flatMap(kindsOf))],
      event_apply_as: [...new Set(families.get(mainId(t))!.flatMap(applyAs))],
      admission_locked: t.status !== 'open' || participantCount > 0,
      sex: t.sex,
      rating_min: t.ratingMin,
      rating_max: t.ratingMax,
      publication: p ? { version: p.number, published_at: isoDateTime(p.publishedAt) } : null,
      has_unpublished_changes: editor ? !p || changesBetween(p.data as Snapshot, snapshotOf(live[i])).length > 0 : null,
      can_publish: editor && t.status !== 'cancelled',
      // Отмена ✳ (30.11.2026, `cancellation.ts`): когда и почему — всем, кто видит турнир.
      cancelled_at: isoDateTime(t.cancelledAt),
      cancel_reason: t.cancelReason,
      can_cancel: access.federation && t.status !== 'finished' && t.status !== 'cancelled' && !t.protocolClosedAt,
    };
  });
}

export const serializeTournament = async (x: Exec, t: Tournament, request: Request, user: User | null) =>
  (await serializeTournaments(x, [t], request, user))[0];

type ParticipantRow = typeof participants.$inferSelect;

/** `ParticipantSerializer`: учётка, отсутствие, рейтинг до/изменение, кем заявлен, карточка для обзора. */
export async function serializeParticipants(x: Exec, rows: ParticipantRow[], request?: Request) {
  if (!rows.length) return [];
  // Все строки — одного турнира: пара и команда приходят своим именем, с игроками и средним рейтингом ✳ (30.12.2026).
  const users = await sideUsers(x, rows[0].tournamentId, rows.map((p) => p.userId));
  const ids = [...new Set([...users.values()].flatMap((u) => [u.id, ...(u.members ?? []).map((m) => m.id)]))];
  const ser = new Map((await serializeUsers([...users.values()], request)).map((u) => [u.id, u]));
  const profs = new Map((await x.select().from(profiles).where(inArray(profiles.userId, ids))).map((p) => [p.userId, p]));
  // Снимок по пояс без фона ✳ (30.12.2026: круглый аватар в узкой колонке карточки обрезался): члена сборной, иначе учётки.
  const figures = new Map((await x.select({ id: usersUser.id, own: usersUser.figure, squad: squad.figure }).from(usersUser).leftJoin(squad, eq(squad.userId, usersUser.id))
    .where(inArray(usersUser.id, ids))).map((r) => [r.id, r.squad || r.own || null]));
  const ratingOf = (list: { id: string }[], title: string) => {
    const value = sideRating(list.map((m) => (profs.has(m.id) ? Number(profs.get(m.id)!.value) : null)), (title ? 'team' : 'doubles') satisfies Discipline);
    return value === null ? null : value.toFixed(2);
  };
  return rows.map((p) => {
    const prof = profs.get(p.userId);
    const team = users.get(p.userId)?.members;
    return {
      id: p.id,
      user: team ? { ...ser.get(p.userId)!, rating: ratingOf(team, p.title) } : ser.get(p.userId),
      title: p.title,
      members: (team ?? []).map((m) => ({ ...m, sex: profs.get(m.id)?.sex ?? '' })),
      joined_at: isoDateTime(p.joinedAt),
      is_absent: p.isAbsent,
      rating_before: p.ratingBefore,
      rating_change: p.ratingChange,
      entered_as: p.enteredAs,
      profile: prof ? { region: prof.region, sex: prof.sex, birth_year: prof.birthYear } : null,
      figure: team ? null : fileUrl(figures.get(p.userId) ?? null, request),
    };
  });
}

export const tournamentRow = async (x: Exec, id: string): Promise<Tournament | null> => {
  if (!/^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i.test(id)) return null;
  const [t] = await x.select().from(tournaments).where(eq(tournaments.id, id));
  return t ?? null;
};
