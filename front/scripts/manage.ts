/* Команды обслуживания ✳ (29.11.2026, замена `python manage.py …` — MIGRATION.md).

   Запуск из front/: npm run manage -- <команда> [--ключ значение …] [файлы …]
   База — DATABASE_URL из .env.local (или окружения). Каждая команда — одна транзакция: ошибка
   откатывает всё, как `@transaction.atomic` у Django. Кроме `long` ✳ (31.12.2026): там часы скачивания, и базу
   в открытой транзакции сервер отключает по простою — каждая запись сохраняется сразу, повтор продолжает. Список команд — `npm run manage -- help`. */

import { closeDatabase, db } from '../src/server/db/client';
import { CommandError, parseArgs, type Args, type Out } from '../src/server/commands/cli';
import { importRatingList } from '../src/server/commands/importList';
import { importOldNews } from '../src/server/commands/importOldNews';
import { importOldSiteFederation } from '../src/server/commands/importOldSiteFederation';
import { importRoster } from '../src/server/commands/importRoster';
import { grantTournamentRole, ROLE_COMMANDS, roleAccount } from '../src/server/commands/roles';
import { seedLeagueDemo, seedNationalDemo, seedRatingDemo } from '../src/server/commands/seeds';
import { seedSiteDemo } from '../src/server/commands/siteDemo';
import { seedTestPlayers } from '../src/server/commands/testPlayers';
import { refreshActivity } from '../src/server/rating/services';
import { settleDue as settleTours } from '../src/server/league/protocol';
import { settleDue } from '../src/server/tournaments/protocol';
import type { Exec } from '../src/server/db/client';

type Command = (x: Exec, args: Args, files: string[], out: Out) => Promise<void>;

/** Подсказка к параметру области роли в справке команды. */
const OPTION_HINT: Record<string, string> = { 'age-group': 'cadet|junior|adult', region: '"Алматы"', club: '"Название"' };

const COMMANDS: Record<string, { help: string; run: Command; long?: boolean }> = {
  ...Object.fromEntries(Object.keys(ROLE_COMMANDS).map((name) => [name, {
    help: `--email --name [--password] [--phone]${(ROLE_COMMANDS[name].options ?? []).map((o) => ' --' + o + ' ' + (OPTION_HINT[o] ?? '…')).join('')}${name === 'create_club_coach' ? ' [--teams "Команда 1,Команда 2"]' : ''}${name === 'create_referee' ? ' [--region "Алматы"]' : ''}`,
    run: (x, a, _f, out) => roleAccount(x, name, a, out),
  }])),
  grant_tournament_role: { help: '--email --tournament "Название" [--kind referee] — должность в турнире', run: (x, a, _f, out) => grantTournamentRole(x, a, out) },
  seed_rating_demo: { help: '[--reset] — показательный рейтинг', run: (x, a, _f, out) => seedRatingDemo(x, a, out) },
  seed_test_players: { help: '--tournament "Название" [--count 40] | --reset — тестовые спортсмены в турнир (без рейтинга); --reset — убрать всех', run: (x, a, _f, out) => seedTestPlayers(x, a, out) },
  seed_league_demo: { help: '— показательный сезон Лиги', run: (x, a, _f, out) => seedLeagueDemo(x, a, out) },
  seed_site_demo: { help: '— показательные данные сайта: турнир с сеткой, альбом, видео, событие календаря', run: (x, a, _f, out) => seedSiteDemo(x, a, out) },
  seed_national_demo: { help: '[--extra 30] — показательные планы сборной', run: (x, a, _f, out) => seedNationalDemo(x, a, out) },
  import_rating_list: { help: 'файлы.xlsx [--column rj|ri] [--wipe] [--dry-run] [--update-regions]', run: (x, a, f, out) => importRatingList(x, a, f, out) },
  import_roster: { help: '[--file путь.json] [--reset] — состав сборной РК в рейтинговые карточки', run: (x, a, _f, out) => importRoster(x, a, out) },
  settle_protocols: {
    help: '[--as-of 2026-12-01T10:00:00+05:00] — завершить турниры и туры Лиги, у которых сутки после закрытия протокола прошли (рейтинг)',
    run: async (x, a, _f, out) => {
      const raw = a['as-of'];
      const now = typeof raw === 'string' ? new Date(raw) : new Date();
      if (Number.isNaN(now.getTime())) throw new CommandError('--as-of — дата и время.');
      out(`Завершено турниров: ${await settleDue(x, now)}`);
      out(`Завершено туров Лиги: ${await settleTours(x, now)}`);
    },
  },
  seed_attestation_demo: {
    help: '[--reset] [--grant email] — показательная база аттестации (5 тем, 25 вопросов); --grant — добавить судье попытку',
    run: async (x, a, _f, out) => (await import('../src/server/commands/seedAttestation')).seedAttestationDemo(x, a, out),
  },
  attestation_reminders: {
    help: '[--as-of 2026-12-01] — напомнить судьям, у кого аттестация истекает в пределах дней напоминания (одно на срок)',
    run: async (x, a, _f, out) => {
      const raw = a['as-of'];
      const now = typeof raw === 'string' ? new Date(raw) : new Date();
      if (Number.isNaN(now.getTime())) throw new CommandError('--as-of — дата.');
      out(`Напоминаний отправлено: ${await (await import('../src/server/attestation/service')).sendReminders(x, now)}`);
    },
  },
  import_old_site_media: { help: 'dump.sql [--origin https://ttfrk.kz] [--dry-run] — галерея и документы старого сайта', run: async (x, a, f, out) => (await import('../src/server/commands/importOldSiteMedia')).importOldSiteMedia(x, a, f, out) },
  import_old_news: { help: 'dump.sql [--origin https://ttfrk.kz] [--media <папка public старого сайта>] [--dry-run] — новости старого сайта', run: (x, a, f, out) => importOldNews(x, a, f, out) },
  demo_account: { help: '<почта> [--off] — отметить учётку проверочной: в списках людей её не будет', run: async (x, a, f, out) => (await import('../src/server/commands/demoAccount')).demoAccount(x, a, f, out) },
  link_news_languages: { help: '[--dry-run] — свести перенесённые русские и казахские новости в одну', run: async (x, a, _f, out) => (await import('../src/server/commands/linkNewsLanguages')).linkNewsLanguages(x, a, out) },
  import_live_site: { help: '[--origin https://ttfrk.kz] [--cache <папка>] [--dry-run] — новости и документы с живого старого сайта, которых нет в дампе', run: async (x, a, _f, out) => (await import('../src/server/commands/importLiveSite')).importLiveSite(x, a, out) },
  import_old_calendar: { help: '[--origin https://ttfrk.kz] [--cache <папка>] [--dry-run] — календарь старого сайта в календарь нового', run: async (x, a, _f, out) => (await import('../src/server/commands/importOldCalendar')).importOldCalendar(x, a, out) },
  import_old_results: { long: true, help: '[--origin https://ttfrk.kz] [--cache <папка>] [--dry-run] — протоколы страницы «Результаты» старого сайта в «Документы»', run: async (x, a, _f, out) => (await import('../src/server/commands/importOldResults')).importOldResults(x, a, out) },
  copy_old_site_files: { long: true, help: '[--limit 300] [--media <папка public старого сайта>] [--cache <папка>] [--dry-run] — снимки и файлы старого сайта в своё хранилище, порцией', run: async (x, a, _f, out) => (await import('../src/server/commands/copyOldSiteFiles')).copyOldSiteFiles(x, a, out) },
  import_old_site_federation: {
    help: '[--media <папка public старого сайта>] [--dry-run] — руководство, партнёры и контакты старого сайта (недостающее, без перезаписи)',
    run: (x, a, _f, out) => importOldSiteFederation(x, a, out),
  },
  refresh_activity: {
    help: '— пересчитать статусы активности (п. 18)',
    run: async (x, _a, _f, out) => {
      for (const [status, n] of Object.entries(await refreshActivity(x))) out(`${status}: ${n}`);
      out('Статусы пересчитаны');
    },
  },
};

/** Одна команда в своей транзакции; ошибка команды — сообщение и код выхода 1. */
async function runOne(argv: string[]): Promise<boolean> {
  const [name, ...rest] = argv;
  const [args, files] = parseArgs(rest);
  try {
    const { run, long } = COMMANDS[name];
    const out: Out = (line) => console.log(line);
    if (long) await run(db(), args, files, out);
    else await db().transaction((tx) => run(tx, args, files, out));
    return true;
  } catch (e) {
    if (e instanceof CommandError) {
      console.error(`CommandError: ${e.message}`);
      return false;
    }
    throw e;
  }
}

/** `batch` — команды списком JSON на stdin (`[["create_player", "--email", …], …]`): одним процессом, каждая
    в своей транзакции. Так засев сквозных проверок не поднимает процесс на каждую учётку. */
async function batch(): Promise<boolean> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) chunks.push(chunk as Buffer);
  const list = JSON.parse(Buffer.concat(chunks).toString('utf8')) as string[][];
  for (const argv of list) {
    if (!COMMANDS[argv[0]]) { console.error(`Нет такой команды: ${argv[0]}`); return false; }
    if (!(await runOne(argv))) return false;
  }
  return true;
}

async function main() {
  const argv = process.argv.slice(2);
  const [name] = argv;
  try {
    if (name === 'batch') { if (!(await batch())) process.exitCode = 1; return; }
    if (!name || name === 'help' || !COMMANDS[name]) {
      if (name && name !== 'help') console.error(`Нет такой команды: ${name}`);
      for (const [cmd, c] of Object.entries(COMMANDS)) console.log(`  ${cmd} ${c.help}`);
      process.exitCode = name && name !== 'help' ? 1 : 0;
      return;
    }
    if (!(await runOne(argv))) process.exitCode = 1;
  } finally {
    await closeDatabase();
  }
}

void main();
