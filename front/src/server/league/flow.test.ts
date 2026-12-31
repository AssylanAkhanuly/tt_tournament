import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { leagueTeam } from '../db/schema';
import { localToday } from '../http/drf';
import { withTestDatabase } from '../testing/db';
import { makeUser } from '../testing/factories';
import { as, LEAGUE_TABLES, ratingCard } from '../testing/league';
import * as a from './applicationRoutes';
import * as r from './routes';

/* Весь путь команды ЕЛНТ по ролям ✳ (29.12.2026, LEAGUE.md «Заявка команды», «Роли Лиги»): представитель заводит и подаёт,
   финансы подтверждают взнос, менеджер реестра — нового игрока, менеджер по заявкам — состав; дальше тур, передача. */

withTestDatabase(LEAGUE_TABLES);

const plusDays = (n: number) => new Date(Date.parse(`${localToday()}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

let w: Awaited<ReturnType<typeof makeWorld>>;
async function makeWorld() {
  const who = async (name: string, ...roles: string[]) => { const email = `${roles[0] ?? 'coach'}-${name.length}-${name.charCodeAt(0)}@league.test`; const u = await makeUser({ name, email, roles }); return { id: u.id, email, api: as(u.id) }; };
  const admin = await who('Администратор', 'league_admin');
  const season = (await admin.api.post(r.seasonCreateRoute, { year: 2027, name: 'Сезон 2027', registration_until: plusDays(10) })).data.id as string;
  const division = (await admin.api.post(r.divisionCreateRoute, { season_id: season, gender: 'm', name: 'Суперлига', level: 1 })).data.id as string;
  await admin.api.patch(a.divisionPatchRoute, { fee: '500000' }, division);
  const players = [];
  for (let i = 0; i < 4; i++) { const p = await makeUser({ name: `Игрок ${i}` }); await ratingCard(p.id); players.push(p.id); }
  return {
    admin, season, division, players, owner: await who('Представитель', 'team_owner'), coach: await who('Тренер'), other: await who('Другой', 'team_owner'),
    money: await who('Финансы', 'league_finance'), registry: await who('Реестр', 'league_registry'), staff: await who('Заявки', 'league_applications'),
    watcher: await who('Наблюдатель', 'league_observer'),
  };
}
beforeEach(async () => { w = await makeWorld(); });

async function draft(api = w.owner.api, players = w.players, name = 'Команда') {
  const res = await api.post(r.divisionTeamsRoute, { club_id: null, name, city: 'Астана' }, w.division);
  expect([res.status, res.data.status]).toEqual([201, 'draft']);
  for (const p of players) expect((await api.post(r.teamMembersRoute, { user_id: p }, res.data.id)).status).toBe(201);
  return res.data.id as string;
}
const paid = (team: string) => db().update(leagueTeam).set({ receiptFile: 'league/receipts/x.pdf', paymentStatus: 'review' }).where(eq(leagueTeam.id, team));
async function accepted(api = w.owner.api, players = w.players, name = 'Команда') {
  const team = await draft(api, players, name);
  await paid(team);
  await api.post(a.teamSubmitRoute, {}, team);
  await w.staff.api.post(r.teamDecideRoute, { decision: 'accept' }, team);
  await w.money.api.post(a.teamPaymentRoute, { decision: 'accept', amount: '500000' }, team);
  return team;
}

describe('team application', () => {
  it('a team is created together with its players, or not at all', async () => {
    const found = await w.owner.api.get(r.divisionCandidatesRoute, w.division);
    expect(found.data.map((p: { id: string }) => p.id).sort()).toEqual([...w.players].sort());
    expect((await w.watcher.api.get(r.divisionCandidatesRoute, w.division)).status).toBe(403);
    const made = await w.owner.api.post(r.divisionTeamsRoute, { name: 'Первая', players: w.players.slice(0, 3) }, w.division);
    expect([made.status, made.data.status]).toEqual([201, 'draft']);
    // Занятые в поиске не показываются, а команда с занятым игроком не заводится.
    expect((await w.other.api.get(r.divisionCandidatesRoute, w.division)).data.map((p: { id: string }) => p.id)).toEqual([w.players[3]]);
    const second = await w.other.api.post(r.divisionTeamsRoute, { name: 'Вторая', players: [w.players[3], w.players[0]] }, w.division);
    expect([second.status, second.data.detail]).toEqual([400, 'Игрок 0 уже в составе команды «Первая» этого сезона.']);
    expect((await db().select({ name: leagueTeam.name }).from(leagueTeam)).map((t) => t.name)).toEqual(['Первая']);
  });

  it('a team may come from another country on the list', async () => {
    const make = (name: string, country?: string) => w.owner.api.post(r.divisionTeamsRoute, { name, city: 'Ташкент', country }, w.division);
    const abroad = (await make('Гости', 'Узбекистан')).data.id;
    expect((await w.owner.api.get(a.teamRoute, abroad)).data.country).toBe('Узбекистан');
    expect((await w.owner.api.get(a.teamRoute, (await make('Свои')).data.id)).data.country).toBe('Казахстан');
    expect((await make('Ошибка', 'Атлантида')).status).toBe(400);
    expect((await w.owner.api.patch(a.teamPatchRoute, { country: 'Монголия', city: 'Улан-Батор' }, abroad)).data).toMatchObject({ country: 'Монголия', city: 'Улан-Батор' });
  });

  it('a receipt is required, and the team is accepted only after both checks', async () => {
    const team = await draft();
    expect((await w.owner.api.post(a.teamSubmitRoute, {}, team)).data.detail).toBe('Приложите чек об оплате взноса.');
    await paid(team);
    expect((await w.owner.api.post(a.teamSubmitRoute, {}, team)).data.status).toBe('submitted');
    expect((await w.staff.api.post(r.teamDecideRoute, { decision: 'accept' }, team)).data.status).toBe('submitted');
    expect((await w.money.api.post(a.teamPaymentRoute, { decision: 'accept', amount: '500000' }, team)).data.status).toBe('accepted');
  });

  it('a player added after the squad check sends the squad back to be checked', async () => {
    const team = await draft();
    await w.owner.api.delete(r.teamMemberRoute, { pk: team, userId: w.players[3] });
    await paid(team);
    await w.owner.api.post(a.teamSubmitRoute, {}, team);
    expect((await w.staff.api.post(r.teamDecideRoute, { decision: 'accept' }, team)).status).toBe(200);
    expect((await w.staff.api.get(a.teamRoute, team)).data.squad_check.ok).toBe(true);
    expect((await w.owner.api.post(r.teamMembersRoute, { user_id: w.players[3] }, team)).status).toBe(201);
    expect((await w.money.api.post(a.teamPaymentRoute, { decision: 'accept', amount: '500000' }, team)).data.status).toBe('submitted');
    expect((await w.staff.api.post(r.teamDecideRoute, { decision: 'accept' }, team)).data.status).toBe('accepted');
  });

  it('money and squad are checked by different people', async () => {
    const team = await draft();
    await paid(team);
    await w.owner.api.post(a.teamSubmitRoute, {}, team);
    expect((await w.staff.api.post(a.teamPaymentRoute, { decision: 'accept', amount: '1' }, team)).status).toBe(403);
    expect((await w.money.api.post(r.teamDecideRoute, { decision: 'accept' }, team)).status).toBe(403);
    expect((await w.watcher.api.post(r.teamDecideRoute, { decision: 'accept' }, team)).status).toBe(403);
  });

  it('a draft is seen only by its own side; the observer sees no payment and no phones', async () => {
    const team = await draft();
    expect((await w.other.api.get(a.teamRoute, team)).status).toBe(404);
    expect((await w.staff.api.get(a.teamRoute, team)).status).toBe(404);
    await paid(team);
    await w.owner.api.post(a.teamSubmitRoute, {}, team);
    const seen = (await w.watcher.api.get(a.teamRoute, team)).data;
    expect([seen.payment, seen.owner.phone, seen.owner.email, seen.members[0].birth_date]).toEqual([null, '', null, null]);
  });

  it('a new player holds the squad until the registry confirms them', async () => {
    const team = await draft();
    const added = await w.owner.api.post(a.newPlayerRoute, { name: 'Новый Игрок', birth_date: '2004-05-06', region: 'Ташкент' }, team);
    expect(added.status).toBe(200);
    await paid(team);
    await w.owner.api.post(a.teamSubmitRoute, {}, team);
    expect((await w.staff.api.post(r.teamDecideRoute, { decision: 'accept' }, team)).data.detail).toContain('Новый Игрок');
    const row = (await w.registry.api.get(a.playersRoute)).data[0];
    expect((await w.registry.api.post(a.playerDecideRoute, { decision: 'confirm' }, row.id)).status).toBe(200);
    expect((await w.staff.api.post(r.teamDecideRoute, { decision: 'accept' }, team)).status).toBe(200);
    expect((await w.staff.api.get(a.teamRoute, team)).data.squad_check.ok).toBe(true);
  });

  it('a duplicate player is replaced by the registry one', async () => {
    const team = await draft();
    const real = await makeUser({ name: 'Новый Игрок Иванович' });
    await ratingCard(real.id, { birthYear: 2004 });
    await w.owner.api.post(a.newPlayerRoute, { name: 'Новый Игрок', birth_date: '2004-05-06', region: 'Ташкент' }, team);
    const row = (await w.registry.api.get(a.playersRoute)).data[0];
    expect(row.similar.map((v: { id: string }) => v.id)).toEqual([real.id]);
    expect((await w.registry.api.post(a.playerDecideRoute, { decision: 'replace', with: real.id }, row.id)).status).toBe(200);
    expect((await w.owner.api.get(a.teamRoute, team)).data.members.map((m: { id: string }) => m.id)).toContain(real.id);
  });
});

describe('after acceptance', () => {
  it('the coach marks three to five players for a tour', async () => {
    const team = await accepted();
    // Тур составляется, когда в лиге хотя бы две принятые команды.
    const rivals: string[] = [];
    for (let i = 0; i < 4; i++) { const p = await makeUser({ name: `Соперник ${i}` }); await ratingCard(p.id); rivals.push(p.id); }
    await accepted(w.other.api, rivals, 'Соперники');
    expect((await w.owner.api.post(a.coachAddRoute, { contact: w.coach.email }, team)).status).toBe(200);
    const tour = (await w.admin.api.post(r.divisionToursRoute, { number: 1, city: 'Астана', starts_on: plusDays(5) }, w.division)).data.id;
    const mark = (ids: string[], api = w.coach.api) => api.post(a.tourSquadRoute, { player_ids: ids }, team, tour);
    expect((await mark(w.players.slice(0, 2))).status).toBe(400);
    expect((await mark(w.players.slice(0, 3), w.other.api)).status).toBe(400);
    expect((await mark(w.players.slice(0, 3))).data.tours[0].player_ids).toHaveLength(3);
  });

  it('a transfer gives the team to another account', async () => {
    const team = await accepted();
    expect((await w.owner.api.post(a.transferAskRoute, { contact: w.other.email }, team)).status).toBe(200);
    const [t] = (await w.admin.api.get(a.transfersRoute)).data;
    expect((await w.staff.api.post(a.transferDecideRoute, { decision: 'approve' }, t.id)).status).toBe(403);
    expect((await w.admin.api.post(a.transferDecideRoute, { decision: 'approve' }, t.id)).status).toBe(200);
    expect((await w.other.api.get(a.teamRoute, team)).data.side).toBe('owner');
    expect((await w.owner.api.get(a.teamRoute, team)).data.side).toBeUndefined();
  });
});

describe('league roles', () => {
  const give = (kind: string, contact: string, division_id?: string) => w.admin.api.post(a.roleGiveRoute, { kind, contact, division_id });

  it('a division administrator works only in their league', async () => {
    const second = (await w.admin.api.post(r.divisionCreateRoute, { season_id: w.season, gender: 'm', name: 'Лига 2', level: 2 })).data.id;
    expect((await give('league_division_admin', w.coach.email, second)).status).toBe(201);
    const team = await draft();
    await paid(team);
    await w.owner.api.post(a.teamSubmitRoute, {}, team);
    expect((await w.coach.api.post(r.teamDecideRoute, { decision: 'accept' }, team)).status).toBe(403);
  });

  it('incompatible roles are refused', async () => {
    expect((await give('league_observer', w.money.email)).data.detail).toContain('Наблюдатель');
    expect((await give('league_judge', w.owner.email)).data.detail).toContain('представлять команду');
    expect((await w.staff.api.post(a.roleGiveRoute, { kind: 'league_support', contact: w.coach.email })).status).toBe(403);
  });
});
