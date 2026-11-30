import 'server-only';

import { eq } from 'drizzle-orm';

import { db, type Exec } from '../db/client';
import { usersRole } from '../db/schema';
import { audit } from '../audit/log';
import { json, readData, type FieldErrors } from '../http/drf';
import { REGIONS } from '../rating/regions';
import { createAccount, readAccount, signedIn } from './accounts';
import { grantRole } from './grants';
import { roleLabel, serializeUser } from './service';

/* Регистрация спортсмена и судьи ✳ (30.11.2026, flows/00 Э0.5, Э0.7; ACCESS.md «Регистрация»). Два пути,
   где человек приходит в систему сам; остальных приглашают (Э1.10). Учётка открывается сразу и сразу
   получает роль: спортсмен — «Спортсмен», судья — «Судья».

   Чего нет по флоу — и почему: ИИН, код из SMS и данные государственной базы (Smart Bridge не
   подключён, QUESTIONS 19); связывания с карточкой, заведённой клубом или федерацией (оно держится на
   ИИН, владелец записи не решён — QUESTIONS 12.10); медсправки из DamuMed; документов судьи и пометки
   «ждёт подтверждения» в реестре судей — реестра с категориями в системе пока нет. Вход — почтой и
   паролем, как у остальных учёток (временно, ТЗ §2). */

const AS: Record<string, 'player' | 'referee'> = { player: 'player', referee: 'referee' };

/** GET /api/auth/signup/ — из чего выбирать регион судье (регионы Казахстана). */
export const signupOptionsRoute = () => json({ regions: REGIONS });

/** POST /api/auth/signup/ {as: player|referee, name, email, phone, password, confirm_password, consent,
 *  region (судье)} — завести учётку с ролью и войти. Согласие на обработку персональных данных
 *  обязательно (Э0.5); второго согласия — на запрос в Smart Bridge — нет, как нет и запроса. */
export async function signupRoute(request: Request) {
  const data = await readData(request);
  const kind = AS[String(data.as ?? '')];
  if (!kind) return json({ as: ['Спортсмен или судья.'] }, { status: 400 });
  const x = db();
  const result = await x.transaction(async (raw) => {
    const tx = raw as unknown as Exec;
    const fields = await readAccount(tx, data);
    const errors: FieldErrors = fields.ok ? {} : { ...fields.errors };
    // Регион постоянного учёта судьи (Э0.7): от него коэффициент 1,5 за выезд в рейтинге судей.
    const region = String(data.region ?? '').trim();
    if (kind === 'referee' && !REGIONS.includes(region)) errors.region = ['Выберите регион.'];
    if (data.consent !== true) errors.consent = ['Нужно согласие на обработку персональных данных.'];
    if (!fields.ok || Object.keys(errors).length) return { errors };
    const user = await createAccount(tx, fields.value);
    const { role } = await grantRole(tx, user.id, { kind }, null);
    // Регион судьи — поле `region` его роли «Судья»: у учётки своего поля региона нет.
    if (kind === 'referee') await tx.update(usersRole).set({ region }).where(eq(usersRole.id, role.id));
    await audit(tx, {
      actor: user, role: kind, action: 'registered', object: { type: 'user', id: user.id, label: user.name }, subjectId: user.id,
      details: [{ label: 'Роль', before: null, after: kind === 'referee' ? `${roleLabel(kind)} · ${region}` : roleLabel(kind) }],
    });
    return { user };
  });
  if ('errors' in result) return json(result.errors, { status: 400 });
  return signedIn(await serializeUser(result.user, request), result.user.id, 201);
}
