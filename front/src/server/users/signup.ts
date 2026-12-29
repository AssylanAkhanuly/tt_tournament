import 'server-only';

import { eq, sql } from 'drizzle-orm';

import { hasRole, withLogin, type User } from '../auth/session';
import { db, type Exec } from '../db/client';
import { usersRole, usersUser } from '../db/schema';
import { audit } from '../audit/log';
import { remove } from '../files/storage';
import { json, readData, type FieldErrors } from '../http/drf';
import { ATHLETE_REGIONS, REGIONS } from '../rating/regions';
import { uploadFrom } from '../registration/routes';
import { readIdentity, readPersonal, ticked } from '../registration/rules';
import { createRegistration, registrationOf, storeIdentity } from '../registration/service';
import { createAccount, readAccount, samePhone, signedIn } from './accounts';
import { TEAM_OWNER } from '../league/access';
import { GrantError, grantRole } from './grants';
import { roleLabel, serializeUser, userById } from './service';

/* Регистрация спортсмена и судьи ✳ (30.11.2026, flows/00 Э0.5, Э0.7; ACCESS.md «Регистрация»). Два пути,
   где человек приходит в систему сам; остальных приглашают (Э1.10). Учётка открывается сразу и сразу
   получает роль: спортсмен — «Спортсмен», судья — «Судья». Спортсмен ✳ (20.12.2026) и судья ✳ (21.12.2026, просьба владельца продукта: «судье — те же шаги») указывают ещё дату
   рождения, пол и регион, прикладывают документ и подтверждают, что данные достоверны: человек входит сразу, но «не
   подтверждён», пока его не проверит технический специалист (`registration/service.ts`).

   Чего нет по флоу — и почему: ИИН, код из SMS и данные государственной базы (Smart Bridge не
   подключён, QUESTIONS 19); связывания с карточкой, заведённой клубом или федерацией (оно держится на
   ИИН, владелец записи не решён — QUESTIONS 12.10); медсправки из DamuMed. Вход — почтой и
   паролем, как у остальных учёток (временно, ТЗ §2). */

const AS: Record<string, 'player' | 'referee'> = { player: 'player', referee: 'referee' };
/** Представитель команды ЕЛНТ ✳ (29.12.2026, LEAGUE.md «Заявка команды»): без документа и проверки личности — проверяют его заявку. */
const TEAM = 'team';

const registered = (x: Exec, user: User, kind: string, title: string) => audit(x, {
  actor: user, role: kind, action: 'registered', object: { type: 'user', id: user.id, label: user.name }, subjectId: user.id, details: [{ label: 'Роль', before: null, after: title }],
});

async function signupTeam(request: Request, data: Record<string, unknown>) {
  const result = await db().transaction(async (raw) => {
    const tx = raw as unknown as Exec;
    const fields = await readAccount(tx, data);
    const errors: FieldErrors = fields.ok ? {} : { ...fields.errors };
    if (!String(data.phone ?? '').trim()) errors.phone = ['Укажите телефон.'];
    if (!ticked(data.consent)) errors.consent = ['Нужно согласие на обработку персональных данных.'];
    if (!fields.ok || Object.keys(errors).length) return { errors };
    const user = await createAccount(tx, fields.value);
    await grantRole(tx, user.id, { kind: TEAM_OWNER }, null);
    await registered(tx, user, TEAM_OWNER, roleLabel(TEAM_OWNER));
    return { user };
  });
  if ('errors' in result) return json(result.errors, { status: 400 });
  return signedIn(await serializeUser(result.user, request), result.user.id, 201);
}

/** GET /api/auth/signup/ — из чего выбирать регион: судье — регионы Казахстана, спортсмену — ещё и страны СНГ. */
export const signupOptionsRoute = () => json({ regions: REGIONS, athlete_regions: ATHLETE_REGIONS });

/** POST /api/auth/signup/ формой (`multipart`) {as: player|referee, name, email, phone, password, confirm_password, consent,
 *  birth_date, sex, region, truthful, identity} — завести учётку с ролью и войти. Согласие на обработку персональных данных
 *  обязательно (Э0.5); второго согласия — на запрос в Smart Bridge — нет, как нет и запроса. */
export async function signupRoute(request: Request) {
  const data = await readData(request);
  if (data.as === TEAM) return signupTeam(request, data);
  const kind = AS[String(data.as ?? '')];
  if (!kind) return json({ as: ['Спортсмен, судья или представитель команды.'] }, { status: 400 });
  const x = db();
  const personal = readPersonal(data);
  const identity = readIdentity(await uploadFrom(data.identity));
  // Файл пишется последним, когда проверки пройдены; не прошла транзакция — убирается: документ без учётки хранить незачем.
  let stored: string | null = null;
  const result = await x.transaction(async (raw) => {
    const tx = raw as unknown as Exec;
    const fields = await readAccount(tx, data);
    const errors: FieldErrors = { ...(fields.ok ? {} : fields.errors), ...personal.errors, ...identity.errors };
    // Регион постоянного учёта судьи (Э0.7) — только Казахстан: от него коэффициент 1,5 за выезд в рейтинге судей.
    const region = String(data.region ?? '').trim();
    if (kind === 'referee' && !REGIONS.includes(region)) errors.region = ['Выберите регион Казахстана.'];
    // Телефон обязателен ✳ 21.12.2026: им входят так же, как почтой (`loginEmailRoute`).
    if (!String(data.phone ?? '').trim()) errors.phone = ['Укажите телефон.'];
    if (!ticked(data.consent)) errors.consent = ['Нужно согласие на обработку персональных данных.'];
    if (!fields.ok || Object.keys(errors).length) return { errors };
    const user = await createAccount(tx, fields.value);
    const { role } = await grantRole(tx, user.id, { kind }, null);
    // Регион судьи — поле `region` его роли «Судья»: у учётки своего поля региона нет.
    if (kind === 'referee') await tx.update(usersRole).set({ region }).where(eq(usersRole.id, role.id));
    stored = await storeIdentity(identity.value!);
    await createRegistration(tx, user.id, personal.value!, stored);
    await audit(tx, {
      actor: user, role: kind, action: 'registered', object: { type: 'user', id: user.id, label: user.name }, subjectId: user.id,
      details: [{ label: 'Роль', before: null, after: kind === 'referee' ? `${roleLabel(kind)} · ${region}` : roleLabel(kind) }],
    });
    return { user };
  }).catch(async (e) => {
    await remove(stored);
    throw e;
  });
  if ('errors' in result) return json(result.errors, { status: 400 });
  return signedIn(await serializeUser(result.user, request), result.user.id, 201);
}

/** POST /api/auth/signup/role/ (вошедшему, формой) {as, region; без регистрации — ещё consent, birth_date, sex, truthful,
 *  identity} — добавить себе вторую роль из двух, что заводятся самостоятельно ✳ (21.12.2026, просьба владельца продукта:
 *  «зарегистрироваться и судьёй, и спортсменом»). Вторая регистрация той же почтой упиралась бы в «учётка уже есть», а
 *  вторая учётка не переключается из «Работать как». Данные и документ берутся из прежней регистрации — на проверке они
 *  одни на человека; нет её (учётка по приглашению) — их присылают здесь же, как при регистрации. */
export const addRoleRoute = withLogin(async (request, _ctx, user) => {
  const data = await readData(request);
  if (data.as === TEAM) {
    if (await hasRole(user, TEAM_OWNER)) return json({ as: ['Эта роль у вас уже есть.'] }, { status: 400 });
    try {
      await db().transaction(async (raw) => {
        const tx = raw as unknown as Exec;
        await grantRole(tx, user.id, { kind: TEAM_OWNER }, null);
        await registered(tx, user, TEAM_OWNER, roleLabel(TEAM_OWNER));
      });
    } catch (e) {
      if (e instanceof GrantError) return json({ as: [e.message] }, { status: 400 });
      throw e;
    }
    return json(await serializeUser((await userById(user.id))!, request));
  }
  const kind = AS[String(data.as ?? '')];
  if (!kind) return json({ as: ['Спортсмен, судья или представитель команды.'] }, { status: 400 });
  if (await hasRole(user, kind)) return json({ as: ['Эта роль у вас уже есть.'] }, { status: 400 });
  const x = db();
  const existing = await registrationOf(x, user.id);
  const personal = existing ? null : readPersonal(data);
  const identity = existing ? null : readIdentity(await uploadFrom(data.identity));
  const errors: FieldErrors = { ...personal?.errors, ...identity?.errors };
  const region = String(data.region ?? '').trim();
  if (kind === 'referee' && !REGIONS.includes(region)) errors.region = ['Выберите регион Казахстана.'];
  // Согласие — только вместе с новыми данными: у зарегистрированного оно записано в регистрации ✳ 29.12.2026.
  if (!existing && !ticked(data.consent)) errors.consent = ['Нужно согласие на обработку персональных данных.'];
  if (Object.keys(errors).length) return json(errors, { status: 400 });
  let stored: string | null = null;
  await x.transaction(async (raw) => {
    const tx = raw as unknown as Exec;
    const { role } = await grantRole(tx, user.id, { kind }, null);
    if (kind === 'referee') await tx.update(usersRole).set({ region }).where(eq(usersRole.id, role.id));
    if (!existing) {
      stored = await storeIdentity(identity!.value!);
      await createRegistration(tx, user.id, personal!.value!, stored);
    }
    await audit(tx, {
      actor: user, role: kind, action: 'registered', object: { type: 'user', id: user.id, label: user.name }, subjectId: user.id,
      details: [{ label: 'Роль', before: null, after: kind === 'referee' ? `${roleLabel(kind)} · ${region}` : roleLabel(kind) }],
    });
  }).catch(async (e) => {
    await remove(stored);
    throw e;
  });
  return json(await serializeUser((await userById(user.id))!, request));
});

/** POST /api/auth/signup/check/ {email, phone} — заняты ли почта и телефон ✳ (21.12.2026): шаг «Вход» говорит об этом сразу,
 *  а не после документа и согласия, и ведёт войти — дальше вторая роль добавляется к той же учётке (`addRoleRoute`). Нового
 *  ручка не раскрывает: то же сама регистрация отвечает на занятую почту. Тексты — как у `readAccount`. */
export async function signupCheckRoute(request: Request) {
  const data = await readData(request);
  const email = String(data.email ?? '').trim();
  const phone = String(data.phone ?? '').replace(/[\s()-]/g, '');
  const errors: FieldErrors = {};
  if (email && (await db().select({ id: usersUser.id }).from(usersUser).where(sql`upper(${usersUser.email}) = upper(${email})`).limit(1)).length) {
    errors.email = ['Учётная запись с этой почтой уже есть — войдите.'];
  }
  if (phone && (await db().select({ id: usersUser.id }).from(usersUser).where(samePhone(phone)).limit(1)).length) {
    errors.phone = ['Учётная запись с этим телефоном уже есть — войдите.'];
  }
  return json(errors);
}
