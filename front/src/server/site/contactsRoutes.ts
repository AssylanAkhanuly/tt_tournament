import 'server-only';

import { db, type Exec } from '../db/client';
import { json, notFound, readData } from '../http/drf';
import { adminOnly, siteAdminOnly } from '../users/admin';
import { ContentError } from './collection';
import { clientIp, FeedbackError, listFeedback, setHandled, submitFeedback } from './feedback';
import { refreshLanding } from './landing';
import { saveSettings, siteSettings } from './settings';

/* Ручки контактов и обращений ✳ (03.12.2026, SITE.md «Руководство, партнёры, баннер, контакты, поиск»).
   - GET/PUT `/api/site/settings/` — контакты и соцсети, только администратору федерации.
   - POST `/api/site/feedback/` — обращение гостя (без входа): ловушка, предел с адреса, длины — `feedback.ts`.
   - GET `/api/site/feedback/?state=new|handled&page=` и PATCH `/api/site/feedback/<id>/` `{handled}` — кабинет. */

const tx = <T>(run: (x: Exec) => Promise<T>) => db().transaction((raw) => run(raw as unknown as Exec));

export const settingsGetRoute = siteAdminOnly(async () => json(await siteSettings(db())));

export const settingsPutRoute = siteAdminOnly(async (request, _ctx, user) => {
  const data = await readData(request);
  try {
    const saved = await tx((x) => saveSettings(x, user, data));
    refreshLanding();
    return json(saved);
  } catch (e) {
    if (e instanceof ContentError) return json(e.errors, { status: 400 });
    throw e;
  }
});

export async function feedbackPostRoute(request: Request) {
  try {
    await submitFeedback(db(), await readData(request), clientIp(request));
    return json({ ok: true }, { status: 201 });
  } catch (e) {
    if (e instanceof FeedbackError) return json(e.errors, { status: e.status });
    throw e;
  }
}

// Обращения — только администратору федерации: в них имена и контакты людей, а техническому админу персональные данные
// не показываем (ACCESS.md «Технический админ»).
export const feedbackListRoute = adminOnly(async (request) => {
  const p = new URL(request.url).searchParams;
  const state = p.get('state');
  return json(await listFeedback(db(), {
    state: state === 'new' || state === 'handled' ? state : undefined,
    page: Math.max(Number(p.get('page')) || 1, 1),
    pageSize: Math.min(Math.max(Number(p.get('page_size')) || 20, 1), 100),
  }));
});

export const feedbackPatchRoute = adminOnly<{ params: Promise<{ id: string }> }>(async (request, { params }, user) => {
  const on = (await readData(request)).handled;
  if (typeof on !== 'boolean') return json({ handled: ['Укажите true или false.'] }, { status: 400 });
  const row = await setHandled(db(), user, (await params).id, on);
  return row ? json(row) : notFound();
});
