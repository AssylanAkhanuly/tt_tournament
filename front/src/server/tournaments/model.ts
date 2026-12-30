import 'server-only';

import { randomUUID } from 'node:crypto';

import { tournamentsTournament, tournamentsTournamentparticipant } from '../db/schema';

/* Турнир: умолчания полей модели Django (back/tournaments/models.py) ✳ (29.11.2026). В базе их нет —
   Django подставлял их в Python, поэтому новая строка собирается здесь. */

export type TournamentInsert = typeof tournamentsTournament.$inferInsert;

export function freshTournament(fields: Partial<TournamentInsert> & Pick<TournamentInsert, 'name' | 'createdById'>): TournamentInsert {
  return {
    id: randomUUID(),
    clubId: null,
    description: '',
    joinToken: randomUUID(),
    createdAt: new Date().toISOString(),
    startsAt: null,
    endsAt: null,
    region: '',
    city: '',
    venue: '',
    ageMin: null,
    ageMax: null,
    status: 'open',
    format: 'single_elimination',
    groupSize: 4,
    level: 'republic',
    division: 'main',
    discipline: 'singles',
    isRating: true,
    noThirdPlaceMatch: false,
    gamesToWin: 3,
    refereeRecruitmentOpen: false,
    refereeRecruitmentUntil: null,
    noTableReferees: false,
    annualFeeRequired: false,
    documentsRequired: false,
    brigadeRecruitmentPositions: [],
    brigadeRecruitmentUntil: null,
    playerRecruitmentOpen: true,
    playerRecruitmentUntil: null,
    scheduleStatus: 'none',
    scheduleTables: 4,
    scheduleDays: [],
    scheduleMatchMinutes: 30,
    resultsMode: '',
    finishedAt: null,
    authorityHolderId: null,
    authoritySince: null,
    scheduleSubmittedAt: null,
    templateId: null,
    category: '',
    applicantKinds: ['self'],
    participantLimit: null,
    regionQuota: null,
    sex: '',
    ratingMin: null,
    ratingMax: null,
    ...fields,
  };
}


export type ParticipantInsert = typeof tournamentsTournamentparticipant.$inferInsert;

/** Участник турнира: умолчания модели `TournamentParticipant`. */
export function freshParticipant(fields: Partial<ParticipantInsert> & Pick<ParticipantInsert, 'tournamentId' | 'userId'>): ParticipantInsert {
  return {
    joinedAt: new Date().toISOString(), ratingBefore: null, ratingChange: null, isAbsent: false, place: null,
    enteredAs: '', enteredById: null, medicalAt: null, medicalById: null, medicalNote: '', medicalStatus: '',
    ...fields,
  };
}
