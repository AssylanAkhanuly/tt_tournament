import { execFileSync } from 'node:child_process';
import path from 'node:path';

/* Известное состояние базы перед прогоном сквозных проверок.

   1. Показательный рейтинг. Тесты рейтинга сверяют конкретные числа, а числа
      берутся из базы. Команда `seed_rating_demo --reset` сносит прежний
      показательный набор, возвращает коэффициенты к значениям по умолчанию и
      считает рейтинг БОЕВЫМ расчётом: подставь мы числа руками, проверка
      перестала бы проверять расчёт.
   2. Учётки председателя ГСК и администратора федерации для проверок входа. Своя, отдельная от
      той, которой пользуются руками: тесты не должны зависеть от чужого пароля.
      Команда идемпотентна — роль выдаётся, пароль переставляется.

   Дев-база при этом меняется — это её назначение. Команды — `npm run manage` сервера Next ✳ (29.11.2026,
   замена `python manage.py`, MIGRATION.md): все одним процессом (`manage.ts batch`), каждая в своей
   транзакции.

   Путь считается от рабочей папки, а не через `import.meta`: Playwright грузит
   этот файл как CommonJS, и `import.meta` там — синтаксическая ошибка. */


/** Учётка председателя для сквозных проверок — та же, что в `login.spec.ts`. */
export const E2E_GSK = { email: 'e2e-gsk@fnt.kz', password: 'E2e-Gsk-2026' };

/** Спортсмен и судья ✳ (28.10.2026) — кабинеты пока пустые, `workspaces.spec.ts`. */
export const E2E_PLAYER = { email: 'e2e-player@fnt.kz', password: 'E2e-Player-2026' };
export const E2E_REFEREE = { email: 'e2e-referee@fnt.kz', password: 'E2e-Referee-2026' };
/** Бригада турнира ✳ (24.11.2026, `brigade.spec.ts`): главный секретарь и
 *  заместитель главного судьи — судьи, должность им дают в коллегии турнира. */
export const E2E_SECRETARY = { email: 'e2e-secretary@fnt.kz', password: 'E2e-Secretary-2026' };
export const E2E_DEPUTY = { email: 'e2e-deputy@fnt.kz', password: 'E2e-Deputy-2026' };

/** Старший тренер региона ✳ (19.11.2026) — заявка на главный старт,
 *  `admission.spec.ts`. Регион — такой, где у засева спортсменов нет: проверка
 *  заводит своих «[e2e] » и не зависит от загруженного листа. */
export const E2E_COACH = { email: 'e2e-coach@fnt.kz', password: 'E2e-Coach-2026', region: 'Улытауская область' };

/** Главный тренер и врач сборной ✳ (19.11.2026) — `national.spec.ts`. */
export const E2E_NATIONAL_COACH = { email: 'e2e-national-coach@fnt.kz', password: 'E2e-National-2026' };
export const E2E_DOCTOR = { email: 'e2e-doctor@fnt.kz', password: 'E2e-Doctor-2026' };
export const E2E_PERSONAL_COACH = { email: 'e2e-personal-coach@fnt.kz', password: 'E2e-Personal-2026' };
export const E2E_PSYCHOLOGIST = { email: 'e2e-psychologist@fnt.kz', password: 'E2e-Psych-2026' };
export const E2E_TEAM_COACH = { email: 'e2e-team-coach@fnt.kz', password: 'E2e-TeamCoach-2026', ageGroup: 'junior' };

/** Администратор клуба ✳ (19.11.2026) — `club.spec.ts`. Клуб «[e2e] » сносит
 *  засев вместе с командами, команда заводит его заново. */
export const E2E_CLUB_ADMIN = { email: 'e2e-club-admin@fnt.kz', password: 'E2e-Club-2026', club: '[e2e] Клуб администратора' };

/** Кабинеты ролей 3–4, 15, 23–25 ✳ (30.11.2026) — `role-cabinets.spec.ts`. Судья региона — с регионом учёта
 *  председателя; тренер клуба заводится спортсменом: доступ к клубу ему выдаёт руководитель в самой проверке
 *  (роль клуба уходит вместе с клубом «[e2e] » при засеве). */
export const E2E_SPORTS_MANAGER = { email: 'e2e-sports-manager@fnt.kz', password: 'E2e-Sports-2026' };
export const E2E_COMPETITIONS_MANAGER = { email: 'e2e-competitions-manager@fnt.kz', password: 'E2e-Events-2026' };
export const E2E_REGION_CHAIR = { email: 'e2e-region-chair@fnt.kz', password: 'E2e-Region-2026', region: 'Улытауская область' };
export const E2E_REGION_REFEREE = { email: 'e2e-region-referee@fnt.kz', password: 'E2e-RegionRef-2026', name: 'Судья Улытау (проверки)' };
export const E2E_CLUB_HEAD = { email: 'e2e-club-head@fnt.kz', password: 'E2e-Head-2026', club: '[e2e] Клуб руководителя' };
export const E2E_CLUB_COACH = { email: 'e2e-club-coach@fnt.kz', password: 'E2e-ClubCoach-2026', name: 'Тренер клуба (проверки)' };
export const E2E_LAWYER = { email: 'e2e-lawyer@fnt.kz', password: 'E2e-Lawyer-2026' };
export const E2E_ECONOMIST = { email: 'e2e-economist@fnt.kz', password: 'E2e-Economist-2026' };
/** Технический специалист ✳ (20.12.2026) — `registration.spec.ts`. */
export const E2E_TECHNICIAN = { email: 'e2e-technician@fnt.kz', password: 'E2e-Technician-2026' };

/** Технический админ ✳ (28.12.2026, роль 27) — `site-federation.spec.ts`. */
export const E2E_TECHNICAL_ADMIN = { email: 'e2e-technical-admin@fnt.kz', password: 'E2e-Technical-2026' };

/** Учётка администратора федерации — для `dashboard.spec.ts`. */
export const E2E_ADMIN = { email: 'e2e-admin@fnt.kz', password: 'E2e-Admin-2026' };

/** Команды засева — копятся и выполняются разом в конце `globalSetup`. */
const queue: string[][] = [];
const manage = (...args: string[]) => { queue.push(args); };

function runQueue() {
  const tsx = path.resolve(process.cwd(), 'node_modules/tsx/dist/cli.mjs');
  execFileSync(process.execPath, [tsx, '--conditions=react-server', '--env-file-if-exists=.env.local', 'scripts/manage.ts', 'batch'], {
    cwd: process.cwd(),
    input: JSON.stringify(queue),
    stdio: ['pipe', 'inherit', 'inherit'],
  });
}

export default function globalSetup() {
  manage('seed_rating_demo', '--reset');
  manage(
    'create_gsk_chairman',
    '--email', E2E_GSK.email,
    '--name', 'Председатель ГСК (проверки)',
    '--password', E2E_GSK.password,
  );
  manage(
    'create_federation_admin',
    '--email', E2E_ADMIN.email,
    '--name', 'Администратор федерации (проверки)',
    '--password', E2E_ADMIN.password,
  );
  // Вторая роль той же учётки — чтобы проверить переключение ролей в меню
  // человека (`dashboard.spec.ts`). Пароль не передаём: он уже задан выше.
  manage('create_gsk_chairman', '--email', E2E_ADMIN.email, '--name', 'Администратор федерации (проверки)');
  // И судья ✳ (30.10.2026): у живой учётки администратора ролей несколько, и в
  // кабинете судьи она обязана видеть турнир как судья (`workspaces.spec.ts`).
  manage('create_referee', '--email', E2E_ADMIN.email, '--name', 'Администратор федерации (проверки)');
  manage('create_player', '--email', E2E_PLAYER.email, '--name', 'Спортсмен (проверки)', '--password', E2E_PLAYER.password);
  manage('create_referee', '--email', E2E_REFEREE.email, '--name', 'Судья (проверки)', '--password', E2E_REFEREE.password);
  manage('create_referee', '--email', E2E_SECRETARY.email, '--name', 'Секретарь (проверки)', '--password', E2E_SECRETARY.password);
  manage('create_referee', '--email', E2E_DEPUTY.email, '--name', 'Заместитель (проверки)', '--password', E2E_DEPUTY.password);
  manage(
    'create_regional_head_coach',
    '--email', E2E_COACH.email,
    '--name', 'Старший тренер (проверки)',
    '--password', E2E_COACH.password,
    '--region', E2E_COACH.region,
  );
  manage('create_national_head_coach', '--email', E2E_NATIONAL_COACH.email, '--name', 'Главный тренер сборной (проверки)', '--password', E2E_NATIONAL_COACH.password);
  manage('create_national_doctor', '--email', E2E_DOCTOR.email, '--name', 'Врач сборной (проверки)', '--password', E2E_DOCTOR.password);
  manage('create_personal_coach', '--email', E2E_PERSONAL_COACH.email, '--name', 'Личный тренер (проверки)', '--password', E2E_PERSONAL_COACH.password);
  manage('create_national_psychologist', '--email', E2E_PSYCHOLOGIST.email, '--name', 'Психолог сборной (проверки)', '--password', E2E_PSYCHOLOGIST.password);
  manage('create_national_team_coach', '--email', E2E_TEAM_COACH.email, '--name', 'Тренер юношей (проверки)', '--password', E2E_TEAM_COACH.password, '--age-group', E2E_TEAM_COACH.ageGroup);
  manage(
    'create_club_admin',
    '--email', E2E_CLUB_ADMIN.email,
    '--name', 'Администратор клуба (проверки)',
    '--password', E2E_CLUB_ADMIN.password,
    '--club', E2E_CLUB_ADMIN.club,
  );
  manage('create_sports_manager', '--email', E2E_SPORTS_MANAGER.email, '--name', 'Менеджер по спортивной работе (проверки)', '--password', E2E_SPORTS_MANAGER.password);
  manage('create_competitions_manager', '--email', E2E_COMPETITIONS_MANAGER.email, '--name', 'Менеджер по соревнованиям (проверки)', '--password', E2E_COMPETITIONS_MANAGER.password);
  manage('create_regional_referee_chair', '--email', E2E_REGION_CHAIR.email, '--name', 'Председатель коллегии Улытау (проверки)', '--password', E2E_REGION_CHAIR.password, '--region', E2E_REGION_CHAIR.region);
  manage('create_referee', '--email', E2E_REGION_REFEREE.email, '--name', E2E_REGION_REFEREE.name, '--password', E2E_REGION_REFEREE.password, '--region', E2E_REGION_CHAIR.region);
  manage('create_club_head', '--email', E2E_CLUB_HEAD.email, '--name', 'Руководитель клуба (проверки)', '--password', E2E_CLUB_HEAD.password, '--club', E2E_CLUB_HEAD.club);
  manage('create_player', '--email', E2E_CLUB_COACH.email, '--name', E2E_CLUB_COACH.name, '--password', E2E_CLUB_COACH.password);
  manage('create_lawyer', '--email', E2E_LAWYER.email, '--name', 'Юрист (проверки)', '--password', E2E_LAWYER.password);
  manage('create_economist', '--email', E2E_ECONOMIST.email, '--name', 'Экономист (проверки)', '--password', E2E_ECONOMIST.password);
  manage('create_technician', '--email', E2E_TECHNICIAN.email, '--name', 'Технический специалист (проверки)', '--password', E2E_TECHNICIAN.password);
  manage('create_technical_admin', '--email', E2E_TECHNICAL_ADMIN.email, '--name', 'Технический админ (проверки)', '--password', E2E_TECHNICAL_ADMIN.password);
  // Судья «проверки» назначен на демо-чемпионат — роль с областью «турнир»
  // (`dashboard.spec.ts`, раздел «Судьи»). Назначения на экране пока нет.
  manage('grant_tournament_role', '--email', E2E_REFEREE.email, '--tournament', '[demo] Чемпионат Республики Казахстан', '--kind', 'referee');
  runQueue();
}
