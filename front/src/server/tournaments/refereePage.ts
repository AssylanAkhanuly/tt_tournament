import 'server-only';

import { redirect } from 'next/navigation';

import { refereeCabinet, tournamentHref } from '@/entities/tournament/href';

import { pageRequest, pageUser } from '../auth/pageUser';
import { serializeUser } from '../users/service';
import { detailRoute } from './core';
import { myApplicationRoute } from './roster';

/** Страница турнира у судьи — готовой с сервера ✳ (27.12.2026, просьба владельца продукта: страница не должна сперва
 *  предлагать заявку, а потом узнавать, что человек назначен). Должность в бригаде — сразу её рабочая страница; иначе
 *  — турнир (опубликованная версия) и своя заявка: теми же ручками, что зовёт браузер. Гостя уводит на вход оболочка. */
export async function refereePage(id: string, section?: 'my-table') {
  const user = await pageUser();
  if (!user) return null;
  const { roles } = (await serializeUser(user)) as { roles: { kind: string; scope_id?: string | null }[] };
  const cabinet = refereeCabinet(roles, id);
  if (cabinet !== 'referee') redirect(tournamentHref(cabinet, id, section ?? 'info'));
  if (section) return { roles };
  const request = await pageRequest('/?published=1');
  const ctx = { params: Promise.resolve({ pk: id }) };
  const [t, a] = await Promise.all([detailRoute(request, ctx), myApplicationRoute(request, ctx)]);
  return { roles, tournament: t.ok ? await t.json() : null, application: a.ok ? ((await a.json()) as { application: unknown }).application : undefined };
}
