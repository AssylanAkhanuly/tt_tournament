import 'server-only';

import { and, asc, desc, eq, inArray } from 'drizzle-orm';

import type { Exec } from '../db/client';
import {
  ratingRatingprofile as profiles, siteAlbum, siteVideo, tournamentsGroupmatch as groupMatches, tournamentsGroupparticipant as groupParts, tournamentsMatch as matches,
  tournamentsTournamentgroup as groups, tournamentsTournamentparticipant as participants, tournamentsTournamenttemplate as templates, usersUser as users,
} from '../db/schema';
import { isoDateTime, isUuid, localDateOf } from '../http/drf';
import { num } from '../rating/decimal';
import { fio } from '../rating/routes';
import { kindsOf, playersOpen, REGISTRY } from '../tournaments/admission';
import { finalOpen } from '../tournaments/bracketDraw';
import { sectionLabel, sectionMatches, type SectionMatch } from '../tournaments/bracketGraph';
import { hasLowerBracket, isSheetBracket } from '../tournaments/doubleElimPlan';
import { placings } from '../tournaments/placings';
import { playoffStatus } from '../tournaments/playoff';
import { disciplineOf, entriesOf, isSides, sideUsers, type SideMember } from '../tournaments/sides';
import type { EventKind } from '@/shared/lib/events';
import type { Discipline } from '@/shared/lib/side';
import { familyOf, kindOf, mainId } from '../tournaments/events';
import { latestOf, overlay, type Snapshot } from '../tournaments/publication';
import { serializeParticipants, tournamentRow } from '../tournaments/wire';
import { inferCategory, type SiteCategory } from './calendarModel';

/* Страница соревнования для гостя — `/competitions/<id>` ✳ (30.11.2026; SITE.md «Страница соревнования»;
   «ТЗ новый сайт» — «Карточка соревнования»: название, даты, место, описание, положение, программа,
   расписание, результаты).

   - Только опубликованное: черновика для гостя нет (`null` → 404), сведения — из последней версии
     публикации, как у остальных зрителей (`publication.ts`), а не живые поля правки.
   - Состав — участники турнира: ФИО как в рейтинг-листе, регион, год рождения, рейтинг карточки; место — когда
     оно есть (итоговый протокол).
   - Группы — таблицы групп (победы, поражения, очки), как их считает сервер (`standings.ts`).
   - Матчи: сыгранные — со счётом всегда; несыгранные — только когда расписание отправлено (`schedule_status =
     final`): черновик расписания главного судьи гостю не показывается.
   - Отменённый турнир показывается с причиной отмены (TZ.md §4.3: остаётся в календаре с отметкой).

   ✳ 03.12.2026 (SITE.md «Соревнования, календарь, результаты, сборные»):
   - «Результаты» — итоговые места: записанные итоговым протоколом, а без них у завершённого — как их считает
     вкладка «Результаты» кабинета (`placings.ts`): сетка — по кругу вылета, кто в неё не вышел — по месту в группе.
   - «Сетка» — матчи плей-офф кругами для плаката `BracketPoster` (только у сетки на выбывание: в последнем круге
     один матч); несыгранные пары видны, когда расписание отправлено. У сетки «до двух поражений» ✳ (04.12.2026) —
     `sections`: встречи по разделам (верхняя, нижняя, места) с номерами федерации; места — по последней встрече.
   - «Фото» и «Трансляции» — опубликованные альбомы и видео сайта, привязанные к турниру (`site_album`,
     `site_video` с `tournament_id`, миграция 0014).
   - Категория сайта — запись администратора или правило `inferCategory`. */

export type CompetitionParticipant = { id: string; name: string; region: string; birthYear: number | null; rating: number | null; place: number | null; sex: string; members: SideMember[] };
export type CompetitionGroup = { name: string; rows: { id: string; name: string; wins: number; losses: number; points: number }[] };
export type CompetitionMatch = {
  key: string;
  stage: 'group' | 'playoff';
  label: string;
  at: string | null;
  table: number | null;
  player1: string | null;
  player2: string | null;
  /** Кто играет (id учётки) — кабинет спортсмена отмечает свои матчи ✳ (30.11.2026). */
  player1Id: string | null;
  player2Id: string | null;
  score1: number | null;
  score2: number | null;
  winner: 1 | 2 | null;
  finished: boolean;
  /** Идёт сейчас ✳ (10.12.2026 — полоса матчей на главной). */
  live: boolean;
  walkover: boolean;
};

export type CompetitionPlacing = { place: number; id: string; name: string; region: string; wins: number; losses: number };
/** Матч сетки для плаката: круг с нуля, место в круге с нуля (`round = roundNumber − 1`, `slot = matchNumber − 1`). */
export type CompetitionBracketMatch = {
  round: number;
  slot: number;
  a: { id: string; name: string } | null;
  b: { id: string; name: string } | null;
  score1: number | null;
  score2: number | null;
  winner: 'a' | 'b' | null;
  status: 'pending' | 'live' | 'done';
  /** Подпись круга («1/4 финала», «Финал») и время матча по расписанию ✳ 04.12.2026 — для сетки на странице. */
  label: string;
  at: string | null;
};
export type CompetitionAlbum = { slug: string; title: string; cover: string | null; eventOn: string };
export type CompetitionVideo = { id: string; title: string; youtubeId: string; isLive: boolean; publishedOn: string };

export type Competition = {
  id: string;
  name: string;
  description: string;
  startsOn: string | null;
  endsOn: string | null;
  region: string;
  city: string;
  venue: string;
  status: string;
  category: string | null;
  siteCategory: SiteCategory;
  kind: string | null;
  format: string;
  groupSize: number;
  gamesToWin: number;
  /** Разряд ✳ (30.12.2026): одиночный, парный или командный. */
  discipline: Discipline;
  level: string;
  isRating: boolean;
  sex: string;
  ageMin: number | null;
  ageMax: number | null;
  ratingMin: number | null;
  ratingMax: number | null;
  participantLimit: number | null;
  regionQuota: number | null;
  applicants: string[];
  recruitmentOpen: boolean;
  cancelReason: string | null;
  version: number;
  publishedAt: string | null;
  participants: CompetitionParticipant[];
  groups: CompetitionGroup[];
  matches: CompetitionMatch[];
  placings: CompetitionPlacing[];
  bracket: CompetitionBracketMatch[];
  /** Сетка «до двух поражений» ✳ (04.12.2026): встречи по разделам с номерами федерации (у остальных — пусто). */
  sections: SectionMatch<{ id: string; name: string; sex: string }>[];
  albums: CompetitionAlbum[];
  videos: CompetitionVideo[];
  /** Разряды турнира ✳ (30.12.2026); один — пусто. */
  events: (EventKind & { id: string })[];
};

/** Подпись круга плей-офф: последний — «Финал», перед ним — «Полуфинал», «1/4 финала»… `bracket` — это
 *  сетка на выбывание (в последнем круге один матч); у матчей протокола, внесённых списком, кругов нет —
 *  подпись «Круг N» или пусто. */
export function roundLabel(round: number, rounds: number, consolation: boolean, bracket = true): string {
  if (consolation) return 'Утешительный';
  if (!bracket) return rounds > 1 ? `Круг ${round}` : '';
  const left = rounds - round;
  if (left <= 0) return 'Финал';
  if (left === 1) return 'Полуфинал';
  return `1/${2 ** left} финала`;
}

const winnerSide = (winner: string | null, p1: string | null, p2: string | null): 1 | 2 | null =>
  !winner ? null : winner === p1 ? 1 : winner === p2 ? 2 : null;

async function isParticipant(x: Exec, tournamentId: string, userId: string) {
  return (await entriesOf(x, userId, tournamentId)).length > 0;
}

/** `participant` ✳ (14.12.2026): участнику турнира страница открыта и без публикации — по живым данным. Турнир, внесённый
 *  протоколом вручную, мог так и остаться черновиком, а у спортсмена он есть в «Турнирах», и ссылка вела на «не найден». */
export async function competition(x: Exec, id: string, opts: { participant?: string | null } = {}): Promise<Competition | null> {
  if (!isUuid(id)) return null;
  const live = await tournamentRow(x, id);
  if (!live) return null;
  const p = (await latestOf(x, [live.id])).get(live.id);
  if (!p && !(opts.participant && (await isParticipant(x, live.id, opts.participant)))) return null;
  const t = p ? overlay(live, p.data as Snapshot) : live;

  const [kind] = t.templateId !== null ? await x.select({ name: templates.name }).from(templates).where(eq(templates.id, t.templateId)) : [];
  const roster = await x.select({ p: participants, name: users.name, prof: profiles }).from(participants)
    .innerJoin(users, eq(users.id, participants.userId)).leftJoin(profiles, eq(profiles.userId, participants.userId))
    .where(eq(participants.tournamentId, t.id));
  // Пара и команда ✳ (30.12.2026): имя и рейтинг — стороны; человеческих полей (год, регион, пол) у неё нет.
  const sides = await sideUsers(x, t.id, roster.map((r) => r.p.userId));
  const team = isSides(t) ? new Map((await serializeParticipants(x, roster.map((r) => r.p))).map((p) => [p.id, p])) : null;
  const nameOf = new Map(roster.map((r) => [r.p.userId, fio(sides.get(r.p.userId)!.name)]));
  const people = roster
    .map(({ p: part, prof }) => (team ? {
      id: part.userId, name: nameOf.get(part.userId)!, region: '', birthYear: null, rating: num(team.get(part.id)!.user?.rating ?? null), place: part.place, sex: '',
      members: team.get(part.id)!.members,
    } : {
      id: part.userId, name: nameOf.get(part.userId)!, members: [], region: prof?.region ?? '', birthYear: prof?.birthYear ?? null,
      rating: prof && !prof.removedAt ? num(prof.value) : null, place: part.place, sex: sides.get(part.userId)!.sex ?? '',
    }))
    .sort((a, b) => (a.place ?? 1e9) - (b.place ?? 1e9) || (b.rating ?? -1) - (a.rating ?? -1) || a.name.localeCompare(b.name, 'ru'));

  const groupRows = await x.select().from(groups).where(eq(groups.tournamentId, t.id)).orderBy(asc(groups.order), asc(groups.id));
  const gIds = groupRows.map((g) => g.id).concat([-1]);
  const [members, gMatches, bMatches] = await Promise.all([
    x.select().from(groupParts).where(inArray(groupParts.groupId, gIds)),
    x.select().from(groupMatches).where(inArray(groupMatches.groupId, gIds)),
    x.select().from(matches).where(eq(matches.tournamentId, t.id)),
  ]);
  const extra = [...gMatches, ...bMatches].flatMap((m) => [m.player1Id, m.player2Id]).filter((u): u is string => !!u && !nameOf.has(u));
  if (extra.length) for (const u of await x.select({ id: users.id, name: users.name }).from(users).where(inArray(users.id, extra))) nameOf.set(u.id, fio(u.name));
  const who = (u: string | null) => (u ? nameOf.get(u) ?? null : null);

  const groupName = new Map(groupRows.map((g) => [g.id, g.name]));
  const tables: CompetitionGroup[] = groupRows.map((g) => ({
    name: g.name,
    rows: members.filter((m) => m.groupId === g.id)
      .sort((a, b) => b.points - a.points || b.diff - a.diff || b.wins - a.wins || a.seed - b.seed)
      .map((m) => ({ id: m.userId, name: who(m.userId) ?? '—', wins: m.wins, losses: m.losses, points: m.points })),
  }));

  const scheduled = t.scheduleStatus === 'final';
  const shown = (finished: boolean) => finished || scheduled;
  const rounds = Math.max(0, ...bMatches.filter((m) => !m.isConsolation).map((m) => m.roundNumber));
  // Сетка «до двух поражений» ✳ (04.12.2026) — не плакат олимпийской: разделы с номерами федерации (`sections`).
  const double = isSheetBracket(t.format, bMatches);
  const lower = hasLowerBracket(t);
  // Сетка — только у турнира на выбывание: матчи протокола, внесённые вручную (`manual`), — список, а не сетка ✳
  // (11.12.2026: один такой матч без игроков рисовался «Финалом» с двумя «—»). И хоть у одного матча есть игрок.
  const bracket = t.format !== 'manual' && !double && bMatches.some((m) => m.player1Id || m.player2Id)
    && bMatches.filter((m) => !m.isConsolation && m.roundNumber === rounds).length === 1;
  const list: CompetitionMatch[] = [
    ...gMatches.filter((m) => shown(m.status === 'finished')).map((m): CompetitionMatch => ({
      key: 'g' + m.id, stage: 'group', label: `Группа ${groupName.get(m.groupId) ?? ''}`.trim(), at: isoDateTime(m.scheduledAt), table: m.tableNumber,
      player1: who(m.player1Id), player2: who(m.player2Id), player1Id: m.player1Id, player2Id: m.player2Id, score1: m.score1, score2: m.score2, winner: winnerSide(m.winnerId, m.player1Id, m.player2Id),
      finished: m.status === 'finished', live: m.status === 'in_progress', walkover: m.isWalkover,
    })),
    // Проход без соперника — не матч ✳ (30.12.2026): в списке его нет, в сетке он виден.
    ...bMatches.filter((m) => (m.player1Id || m.player2Id) && !(m.status === 'finished' && !(m.player1Id && m.player2Id)) && shown(m.status === 'finished')).map((m): CompetitionMatch => ({
      key: 'b' + m.id, stage: 'playoff', label: double ? `${sectionLabel(m, lower)} · № ${m.matchNumber}` : roundLabel(m.roundNumber, rounds, m.isConsolation, bracket),
      at: isoDateTime(m.scheduledAt), table: m.tableNumber,
      player1: who(m.player1Id), player2: who(m.player2Id), player1Id: m.player1Id, player2Id: m.player2Id, score1: m.score1, score2: m.score2, winner: winnerSide(m.winnerId, m.player1Id, m.player2Id),
      finished: m.status === 'finished', live: playoffStatus(m) === 'in_progress', walkover: m.isWalkover,
    })),
  ];
  // Группы раньше плей-офф; внутри — по времени (без времени — в конце), плей-офф — по кругам.
  const roundOf = new Map(bMatches.map((m) => ['b' + m.id, double ? (m.pool ?? 99) * 1000 + m.matchNumber : m.roundNumber * 1000 + m.matchNumber]));
  list.sort((a, b) => (a.stage === b.stage ? 0 : a.stage === 'group' ? -1 : 1)
    || (a.at ?? '9').localeCompare(b.at ?? '9') || (roundOf.get(a.key) ?? 0) - (roundOf.get(b.key) ?? 0) || a.key.localeCompare(b.key));

  // Сетка для плаката — только у настоящей сетки на выбывание, без утешительных. Клетки — все (плакату нужно
  // дерево целиком), игроки несыгранной пары — когда расписание отправлено (как и в списке матчей).
  const bracketMatches: CompetitionBracketMatch[] = !bracket ? [] : bMatches
    .filter((m) => !m.isConsolation)
    .map((m) => {
      const side = (u: string | null) => (u && shown(m.status === 'finished') ? { id: u, name: who(u) ?? '—' } : null);
      const w = winnerSide(m.winnerId, m.player1Id, m.player2Id);
      return {
        round: m.roundNumber - 1, slot: m.matchNumber - 1, a: side(m.player1Id), b: side(m.player2Id),
        score1: m.status === 'finished' ? m.score1 : null, score2: m.status === 'finished' ? m.score2 : null,
        winner: w === 1 ? 'a' : w === 2 ? 'b' : null, status: m.status === 'finished' ? 'done' : playoffStatus(m) === 'in_progress' ? 'live' : 'pending',
        label: roundLabel(m.roundNumber, rounds, false), at: isoDateTime(m.scheduledAt),
      };
    });

  // Места: записанные итоговым протоколом (`place` участника) — как есть; иначе, у завершённого, — расчёт
  // `placings` по сетке и группам. Матчи протокола, внесённые списком (не сетка: в последнем круге не один матч),
  // мест не дают — их не выдумываем.
  const recorded = roster.filter((r) => r.p.place !== null && r.p.place > 0);
  const results: CompetitionPlacing[] = recorded.length
    ? recorded.map(({ p: part, prof }) => ({ place: part.place!, id: part.userId, name: nameOf.get(part.userId)!, region: team ? '' : prof?.region ?? '', wins: 0, losses: 0 }))
    : live.status === 'finished' && (bracket || double || !bMatches.length)
      ? (await placings(x, t)).flatMap((r) => (r.place === null ? [] : [{ place: r.place, id: r.player.id, name: fio(r.player.name), region: r.player.region, wins: r.wins, losses: r.losses }]))
      : [];
  // Победы и поражения — по сыгранным матчам турнира (у записанных протоколом мест своих чисел нет).
  if (recorded.length) {
    for (const m of [...gMatches, ...bMatches].filter((m) => m.status === 'finished' && m.winnerId)) {
      for (const r of results) {
        if (r.id === m.winnerId) r.wins += 1;
        else if (r.id === m.player1Id || r.id === m.player2Id) r.losses += 1;
      }
    }
  }
  results.sort((a, b) => a.place - b.place || a.name.localeCompare(b.name, 'ru'));
  const [albums, videos] = await Promise.all([
    x.select().from(siteAlbum).where(and(eq(siteAlbum.tournamentId, mainId(live)), eq(siteAlbum.isPublished, true))).orderBy(desc(siteAlbum.eventOn), asc(siteAlbum.title)),
    x.select().from(siteVideo).where(and(eq(siteVideo.tournamentId, mainId(live)), eq(siteVideo.isPublished, true))).orderBy(desc(siteVideo.isLive), desc(siteVideo.publishedOn), asc(siteVideo.title)),
  ]);

  // Разряды турнира ✳ (30.12.2026): у каждого своя страница, здесь — переход между ними; неопубликованных гостю нет.
  const family = await familyOf(x, live);
  const open = family.length > 1 ? await latestOf(x, family.map((f) => f.id)) : null;
  const kinds = kindsOf(t);
  return {
    events: open ? family.filter((f) => f.id === t.id || open.has(f.id)).map((f) => ({ id: f.id, ...kindOf(f) })) : [],
    id: t.id, name: t.name, description: t.description, startsOn: localDateOf(t.startsAt), endsOn: t.endsAt, region: t.region, city: t.city,
    venue: t.venue, status: live.status, category: t.category || null,
    siteCategory: inferCategory(t.name, t.category), kind: kind?.name ?? null, format: t.format, groupSize: t.groupSize,
    gamesToWin: t.gamesToWin, discipline: disciplineOf(t), level: t.level, isRating: t.isRating, sex: t.sex, ageMin: t.ageMin, ageMax: t.ageMax,
    ratingMin: t.ratingMin === null ? null : num(t.ratingMin), ratingMax: t.ratingMax === null ? null : num(t.ratingMax),
    participantLimit: t.participantLimit, regionQuota: t.regionQuota,
    applicants: REGISTRY.filter((a) => kinds.includes(a.key)).map((a) => a.label),
    recruitmentOpen: !!p && playersOpen(live), cancelReason: live.status === 'cancelled' ? live.cancelReason : null,
    // Черновик участнику ✳ (14.12.2026): версии публикации нет — 0 и время заведения.
    version: p?.number ?? 0, publishedAt: p ? isoDateTime(p.publishedAt) : isoDateTime(live.createdAt), participants: people, groups: tables, matches: list,
    placings: results,
    bracket: bracketMatches,
    sections: double
      ? sectionMatches(bMatches, (u) => ({ id: u, name: who(u) ?? '—', sex: sides.get(u)?.sex ?? '' }), { at: (m) => isoDateTime(m.scheduledAt), shown: (m) => shown(m.status === 'finished'), lower, finalOpen: finalOpen(t) })
      : [],
    albums: albums.map((a) => ({ slug: a.slug, title: a.title, cover: a.cover ? (/^https?:\/\//.test(a.cover) ? a.cover : `/media/${a.cover}`) : null, eventOn: a.eventOn })),
    videos: videos.map((v) => ({ id: v.id, title: v.title, youtubeId: v.youtubeId, isLive: v.isLive, publishedOn: v.publishedOn })),
  };
}
