import 'server-only';

import { randomUUID } from 'node:crypto';

import { and, eq, inArray, like } from 'drizzle-orm';

import type { Exec } from '../db/client';
import { tournamentsTournament as tournaments, tournamentsTournamentparticipant as participants, usersUser } from '../db/schema';
import { nowMicro } from '../http/drf';
import { addParticipantRule, RosterError } from '../tournaments/roster';
import { CommandError, flag, type Args, type Out } from './cli';

/* `seed_test_players` ✳ 27.12.2026 (замечание федерации 22.12.2026: «по расписанию тяжело понять, потому что нет людей —
   надо хотя бы человек 40»). Заводит спортсменов «Касымов-Тест Санжар» (пометка в фамилии: сокращённое имя
   «Касымов-Тест С.» её не теряет) и ставит их в названный турнир. Рейтинговых карточек не
   заводит: они попали бы в публичный лист. `--reset` убирает всех тестовых спортсменов вместе с их участием. */

const PHONE = '+7799777';
const LAST = ['Абдрахманов', 'Байжанов', 'Дюсенов', 'Ермеков', 'Жакупов', 'Исаев', 'Касымов', 'Мусин', 'Оразбаев', 'Тлеубаев'];
const FIRST = ['Алихан', 'Бекзат', 'Данияр', 'Ерасыл', 'Марат', 'Нурлан', 'Руслан', 'Санжар', 'Тимур'];
/** 10 и 9 взаимно просты: первые 90 пар «фамилия — имя» не повторяются. */
const MAX = LAST.length * FIRST.length;

export async function seedTestPlayers(x: Exec, a: Args, out: Out) {
  const mine = like(usersUser.phone, `${PHONE}%`);
  if (flag(a, 'reset')) {
    const gone = await x.delete(usersUser).where(and(mine, like(usersUser.name, '%-Тест %'))).returning({ id: usersUser.id });
    out(`Тестовых спортсменов удалено: ${gone.length}`);
    return;
  }
  const count = Number(a.count ?? 40);
  if (!Number.isInteger(count) || count < 1 || count > MAX) throw new CommandError(`--count — от 1 до ${MAX}.`);
  if (!a.tournament) throw new CommandError('Нужен --tournament "Название".');
  const found = await x.select().from(tournaments).where(eq(tournaments.name, a.tournament));
  if (found.length !== 1) throw new CommandError(found.length ? `Турниров «${a.tournament}» несколько — переименуйте один.` : `Турнира «${a.tournament}» нет.`);
  const [t] = found;

  const phones = Array.from({ length: count }, (_, i) => PHONE + String(i + 1).padStart(4, '0'));
  const known = new Map((await x.select().from(usersUser).where(inArray(usersUser.phone, phones))).map((u) => [u.phone, u.id]));
  const inside = new Set((await x.select({ id: participants.userId }).from(participants).where(eq(participants.tournamentId, t.id))).map((p) => p.id));
  let added = 0;
  for (const [i, phone] of phones.entries()) {
    let id = known.get(phone);
    if (!id) {
      id = randomUUID();
      await x.insert(usersUser).values({
        id, phone, name: `${LAST[i % LAST.length]}-Тест ${FIRST[i % FIRST.length]}`, email: null, password: '', isActive: true, isStaff: false, isSuperuser: false, createdAt: nowMicro(), avatar: null,
      });
    }
    if (inside.has(id)) continue;
    const [athlete] = await x.select().from(usersUser).where(eq(usersUser.id, id));
    try { await addParticipantRule(x, t, { title: '', athletes: [athlete] }); } catch (e) {
      if (e instanceof RosterError) throw new CommandError(e.message);
      throw e;
    }
    added += 1;
  }
  out(`В турнир «${t.name}» добавлено тестовых спортсменов: ${added}`);
}
