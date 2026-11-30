import { and, eq, like } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import { db } from '../db/client';
import {
  clubsClubadmin, leagueLeaguedivision, leagueLeagueseason, leagueLeaguetour, nationalNationalteammember, nationalTrainingplan, nationalUmoexam,
  ratingRatingprofile as profiles, tournamentsTournament, usersRole, usersUser,
} from '../db/schema';
import { checkPassword } from '../auth/password';
import { withTestDatabase } from '../testing/db';
import { grant, makeUser } from '../testing/factories';
import { LEAGUE_TABLES } from '../testing/league';
import { NATIONAL_TABLES } from '../testing/national';
import { RATING_TABLES } from '../testing/rating';
import { CommandError, parseArgs } from './cli';
import { roleAccount } from './roles';
import { seedLeagueDemo, seedNationalDemo, seedRatingDemo } from './seeds';

/* Команды обслуживания ✳ (29.11.2026, замена manage.py): учётки с ролью, показательные данные, разбор
   параметров. */

withTestDatabase([...new Set([...RATING_TABLES, ...LEAGUE_TABLES, ...NATIONAL_TABLES, 'tournaments_tournamenttable'])]);

const lines: string[] = [];
const out = (l: string) => lines.push(l);
const run = (work: (x: Parameters<Parameters<ReturnType<typeof db>['transaction']>[0]>[0]) => Promise<void>) => db().transaction(work);

describe('arguments', () => {
  it('options, flags and files', () => {
    expect(parseArgs(['men.xlsx', '--column', 'ri', '--wipe', 'u17.xlsx', '--email=a@b.kz'])).toEqual([{ column: 'ri', wipe: 'true', email: 'a@b.kz' }, ['men.xlsx', 'u17.xlsx']]);
  });
});

describe('role accounts', () => {
  it('a new account needs a password; then the role is granted once; the password can be changed', async () => {
    await expect(run((x) => roleAccount(x, 'create_gsk_chairman', { email: 'Gsk@Fnt.kz', name: 'Председатель' }, out))).rejects.toThrow(CommandError);
    await run((x) => roleAccount(x, 'create_gsk_chairman', { email: 'Gsk@Fnt.kz', name: 'Председатель', password: 'Secret-1' }, out));
    const [u] = await db().select().from(usersUser).where(eq(usersUser.email, 'gsk@fnt.kz'));
    expect(u.phone).toMatch(/^gsk_c-[0-9a-f]{8}$/);
    expect(checkPassword('Secret-1', u.password)).toBe(true);
    lines.length = 0;
    await run((x) => roleAccount(x, 'create_gsk_chairman', { email: 'gsk@fnt.kz', name: 'x', password: 'Secret-2' }, out));
    expect(lines).toEqual(['Пароль обновлён: Председатель <gsk@fnt.kz>', 'Роль уже была: Председатель Главной судейской коллегии']);
    expect(await db().select().from(usersRole).where(eq(usersRole.userId, u.id))).toHaveLength(1);
    expect(checkPassword('Secret-2', (await db().select().from(usersUser).where(eq(usersUser.id, u.id)))[0].password)).toBe(true);
  });

  it('a federation admin becomes staff and superuser', async () => {
    await run((x) => roleAccount(x, 'create_federation_admin', { email: 'adm@fnt.kz', name: 'Админ', password: 'p' }, out));
    const [u] = await db().select().from(usersUser).where(eq(usersUser.email, 'adm@fnt.kz'));
    expect([u.isStaff, u.isSuperuser]).toEqual([true, true]);
  });

  it('a regional coach needs a known region; a team coach — an age group; a club admin gets the club', async () => {
    await expect(run((x) => roleAccount(x, 'create_regional_head_coach', { email: 'r@fnt.kz', name: 'Р', password: 'p', region: 'Луна' }, out))).rejects.toThrow(/Регион/);
    await run((x) => roleAccount(x, 'create_regional_head_coach', { email: 'r@fnt.kz', name: 'Р', password: 'p', region: 'Алматы' }, out));
    const [role] = await db().select().from(usersRole).where(eq(usersRole.kind, 'regional_head_coach'));
    expect([role.scope, role.region]).toEqual(['region', 'Алматы']);
    await expect(run((x) => roleAccount(x, 'create_national_team_coach', { email: 't@fnt.kz', name: 'Т', password: 'p', 'age-group': 'old' }, out))).rejects.toThrow(CommandError);
    await run((x) => roleAccount(x, 'create_national_team_coach', { email: 't@fnt.kz', name: 'Т', password: 'p', 'age-group': 'junior' }, out));
    expect((await db().select().from(usersRole).where(eq(usersRole.kind, 'national_team_coach')))[0].ageGroup).toBe('junior');
    await run((x) => roleAccount(x, 'create_club_admin', { email: 'c@fnt.kz', name: 'К', password: 'p', club: '[e2e] Клуб' }, out));
    await run((x) => roleAccount(x, 'create_club_admin', { email: 'c@fnt.kz', name: 'К', club: '[e2e] Клуб' }, out));
    expect(await db().select().from(clubsClubadmin)).toHaveLength(1);
  });

  it('new cabinet roles ✳ (30.11.2026): region for the regional chair, a club for club roles, the head is not a club admin', async () => {
    await expect(run((x) => roleAccount(x, 'create_regional_referee_chair', { email: 'q@fnt.kz', name: 'Q', password: 'p' }, out))).rejects.toThrow('Нужен параметр --region');
    await run((x) => roleAccount(x, 'create_regional_referee_chair', { email: 'q@fnt.kz', name: 'Q', password: 'p', region: 'Алматы' }, out));
    expect((await db().select().from(usersRole).where(eq(usersRole.kind, 'regional_referee_chair')))[0]).toMatchObject({ scope: 'region', region: 'Алматы' });
    await run((x) => roleAccount(x, 'create_club_head', { email: 'h@fnt.kz', name: 'H', password: 'p', club: '[e2e] Клуб' }, out));
    const [head] = await db().select().from(usersRole).where(eq(usersRole.kind, 'club_head'));
    expect(head.scope).toBe('club');
    expect(await db().select().from(clubsClubadmin)).toHaveLength(0);
    await expect(run((x) => roleAccount(x, 'create_club_coach', { email: 'k@fnt.kz', name: 'K', password: 'p', club: '[e2e] Клуб', teams: 'Нет такой' }, out)))
      .rejects.toThrow('Нет команд клуба: Нет такой');
    for (const kind of ['sports_manager', 'competitions_manager', 'lawyer']) {
      await run((x) => roleAccount(x, 'create_' + kind, { email: kind + '@fnt.kz', name: kind, password: 'p' }, out));
      expect((await db().select().from(usersRole).where(eq(usersRole.kind, kind)))[0].scope).toBe('system');
    }
  });
});

describe('demo seeds', () => {
  it('seed_rating_demo builds the demo rating and --reset clears e2e leftovers and tournament roles', async () => {
    await run((x) => seedRatingDemo(x, {}, out));
    const champ = (await db().select().from(tournamentsTournament).where(like(tournamentsTournament.name, '[demo] Чемпионат%')))[0];
    const referee = await makeUser({ name: 'Судья' });
    await grant(referee.id, 'referee', 'tournament', champ.id);
    const leftover = await makeUser({ name: '[e2e] Спортсмен' });
    lines.length = 0;
    await run((x) => seedRatingDemo(x, { reset: 'true' }, out));
    expect(await db().select().from(usersUser).where(eq(usersUser.id, leftover.id))).toHaveLength(0);
    expect(await db().select().from(usersRole).where(and(eq(usersRole.userId, referee.id), eq(usersRole.scope, 'tournament')))).toHaveLength(0);
    expect(await db().select().from(tournamentsTournament)).toHaveLength(2);
    const values = Object.fromEntries((await db().select({ name: usersUser.name, v: profiles.value }).from(profiles).innerJoin(usersUser, eq(usersUser.id, profiles.userId))).map((r) => [r.name, r.v]));
    // Дубль с неявкой: 28,00 − 0,20 = 27,80; победительница кубка: 25,00 + 0,60 × 0,80 × 0,50 = 25,24.
    expect([values['Сейтказы Арман (дубль)'], values['Бекова Алия']]).toEqual(['27.80', '25.24']);
    expect(lines.at(-1)).toBe('Показательный рейтинг засеян');
  });

  it('seed_league_demo builds a season of 15 leagues with tours in every state', async () => {
    await makeUser({ name: 'Админ', roles: ['federation_admin'] });
    await makeUser({ name: 'Судья', roles: ['referee'] });
    await run((x) => seedLeagueDemo(x, {}, out));
    await run((x) => seedLeagueDemo(x, {}, out));
    expect(await db().select().from(leagueLeagueseason)).toHaveLength(1);
    expect(await db().select().from(leagueLeaguedivision)).toHaveLength(15);
    const states = new Set((await db().select().from(leagueLeaguetour)).map((t) => t.scheduleStatus));
    expect(states).toEqual(new Set(['final', 'draft', 'none']));
  });

  it('seed_national_demo puts the top ten into the squad with plans and UMO', async () => {
    await run((x) => seedRatingDemo(x, {}, out));
    await run((x) => seedNationalDemo(x, { extra: '2' }, out));
    expect(await db().select().from(nationalNationalteammember)).toHaveLength(12);
    expect(await db().select().from(nationalTrainingplan)).toHaveLength(9);
    expect(await db().select().from(nationalUmoexam)).toHaveLength(30);
    await run((x) => seedNationalDemo(x, { extra: '2' }, out));
    expect(await db().select().from(nationalTrainingplan)).toHaveLength(9);
    expect(await db().select().from(nationalUmoexam)).toHaveLength(30);
  });
});
