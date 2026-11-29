# Бэкенд — Claude Context

## Что это и как соотносится со спекой

Действующий прототип (исторически SpinCoach), на котором стоит платформа ФНТ РК.
**Он описывает то, что есть в коде сейчас, а не то, что должно получиться** —
целевые требования лежат в корне: [TZ.md](../TZ.md), модель —
[ARCHITECTURE.md](../ARCHITECTURE.md) и `diagrams/domain.d2`, сценарии ролей —
[ROLES.md](../ROLES.md) и [flows/](../flows/README.md).

Главные расхождения прототипа с целевой моделью — не ошибки документа, а объём
работы впереди:

- **ролей три** (`is_staff`, `ClubAdmin`, игрок), в ТЗ §2 — **четырнадцать** с
  областью и сроком действия;
- **статусов турнира три** (`open | in_progress | finished`), в ТЗ §4.3 —
  **восемь**, и от них зависят права;
- **форматов три**: два сеточных (`single_elimination`, `group_playoff`) и
  `manual` — турнир протоколом вручную ✳ (11.09.2026, пилот): сетки нет, матчи
  турнира, прошедшего вне системы, вносит председатель ГСК
  ([RATING.md](../RATING.md), раздел 5.1). Перечень сеточных форматов
  уточняется у федерации ([QUESTIONS.md](../QUESTIONS.md) §13);
- политик турнира (кто утверждает, куда идёт рейтинг, модель денег) в модели
  ещё нет — см. `TOURNAMENT_TEMPLATE` в `diagrams/domain.d2`.

## Stack
- **Django 5** + **Django REST Framework** + **SimpleJWT** (cookie-based auth)
- **Python 3.9**, venv at `C:\apps\tt_back\venv\Scripts\python.exe`
- ⚠ **Локально стоит Django 4.2.15, а не 5.x.** `requirements.txt` просит `>=5.0`, но
  Django 5 требует Python 3.10+, и на 3.9 не ставится. Код держим совместимым с обеими
  версиями; возможности Django 5.1+ (например `OPTIONS["transaction_mode"]`) локально
  недоступны.
- **Локальная база — SQLite, запись с `BEGIN IMMEDIATE`** ✳ (10.09.2026). Без
  `DATABASE_URL` настройки подменяют движок на `tt_back.sqlite`: транзакция сразу берёт
  право на запись, и второй писатель ждёт (до 20 с), а не падает с «database is locked».
  С обычным `BEGIN` так падала неявка, записанная в одну секунду с исправлением из
  соседней сквозной проверки. Боевой базы (PostgreSQL) это не касается. Проверка —
  `tt_back/test_sqlite.py`.
- **`openpyxl`** ✳ (01.10.2026) — файлы Excel: выгрузка рейтинг-листа (`rating/export.py`).
  Стоит в `requirements.txt`; в локальный venv (`C:\apps\tt_back\venv`) ставится руками —
  без неё не импортируется `rating/views.py`, то есть не поднимается весь API рейтинга.
- Run server: `venv\Scripts\python.exe manage.py runserver`
- Run migrations: `venv\Scripts\python.exe manage.py makemigrations && venv\Scripts\python.exe manage.py migrate`
- Django check: `venv\Scripts\python.exe manage.py check`

## Apps
| App | Purpose |
|-----|---------|
| `users` | Custom phone-based User, JWT cookie auth, user search |
| `tournaments` | ⚠ **Перенесён на сервер Next целиком** ✳ (29.11.2026, `front/src/server/tournaments`, [MIGRATION.md](../MIGRATION.md) строка 5): все ручки, движок сеток (сверка с Python — `tools/dump_bracket_parity.py`), расписание, счёт, допуск. Код здесь остаётся, пока прод без базы у Next; правила правятся там, а не здесь. Tournaments, participants, bracket/group matches, table management |
| `clubs` | Clubs, club admins (ClubAdmin), club tables (ClubTable) |
| `notifications` | In-app notifications feed |
| `rating` | ⚠ **Перенесён на сервер Next** ✳ (29.11.2026, `front/src/server/rating`, [MIGRATION.md](../MIGRATION.md)); команды `import_rating_list`, `import_roster`, `seed_rating_demo`, `refresh_activity` — тоже там: `npm run manage` из `front/` ✳ (29.11.2026). Национальный рейтинг спортсменов. Движок (`engine.py`) — чистая арифметика Положения ФНТ РК без обращений к базе; сборка (`services.py`) читает протокол турнира, зовёт движок и раскладывает результат по журналу и карточкам; API — лист (**порядок строк считает сервер** ✳ 16.09.2026: `GET /api/rating/?sort=колонка` / `?sort=-колонка`, колонки — по белому списку `views.SORT_FIELDS` — `value`, `name`, `birth_year`, `region`; чужая колонка даёт `DEFAULT_ORDER` — по убыванию значения, и имя поля из запроса в `order_by` не попадает; вторым полем сортировки всегда имя, иначе у равных значений порядок плавал бы между запросами; лист постраничный, и сортировать на клиенте значило бы переставлять сто строк вместо всего листа), **выгрузка листа в Excel** ✳ 01.10.2026 (`GET /api/rating/export/`, `RatingExportView`, `AllowAny`: тот же `_apply_filters` и `_order`, что у листа, но без страниц — в файл идёт весь отбор; сам файл собирает `export.py` на `openpyxl`: пять колонок экрана, рейтинг числом с форматом `0.00`, фамилия прописными — правило `fio()` повторяет фронтовое, пустые год и регион пустыми ячейками; имя `rating-ГГГГ-ММ-ДД.xlsx`, `Cache-Control: no-store`), карточка, заведение спортсмена (старт считает сервер по п. 6.1, 6.3, 17.4), фиксация неявки, исправление значения, объединение дублей, протоколы (список, страница, предпросмотр, утверждение с пересчётом, возврат на доработку) и турниры протоколом вручную ✳ (11.09.2026): `manual.py` заводит турнир формата `manual`, участников и матчи, а утверждение уходит в тот же `set_protocol` → `apply_tournament` — второго расчёта нет. Возрастные категории соревнования ✳ (15.09.2026, решение федерации): турнир вручную заводится со списком `age_categories` (диапазоны дат рождения), а `GET /api/rating/protocols/<id>/candidates/` отдаёт кандидатов из рейтинга, уже отобранных по категориям турнира (`category` — одна из них), полу и поиску; участники на странице протокола несут `sex`, `birth_year`, `birth_date`, `region` и `categories`. Правило «подходит по возрасту» одно — `ages.py`, запросом к базе (без даты — по году, наше допущение, QUESTIONS 5.17). **Регион — из закреплённого списка** ✳ (16.09.2026, замечания федерации): `regions.py` держит единственный список (`CITIES` — три города республиканского значения, `OBLASTS` — семнадцать областей, `REGIONS` — они же вместе, города первыми) и `clean()`, который возвращает регион из списка, пустую строку («не указан») или `None` для чужого; `services.create_athlete` на `None` отвечает 400, и это единственный вход новых карточек — мимо проверки не завести ни через `athletes/`, ни через `new` в участниках турнира. `GET /api/rating/regions/` (`RatingRegionsView`, `AllowAny`) отдаёт список экрану, чтобы он не повторял его у себя. Старые написания («БҚО», «Қарағанды обл.») не трогали — QUESTIONS 5.21, 5.22. Матч может играться до 5 побед ✳ (16.09.2026): `manual.GAMES_TO_WIN = (2, 3, 4, 5)`. Коэффициенты (`RatingParams`) — `GET /api/rating/params/` (`AllowAny`, с `sources`) и `PATCH` (председатель ГСК), предпросчёт `POST /api/rating/preview/` (`AllowAny`, ничего не сохраняет; без спортсменов отдаёт только `insights` — `analysis.py`), журнал всех изменений `GET /api/rating/journal/` (председатель ГСК; `kind`, `q`, `user_id`, страницы) ✳ — восстановлены 03.11.2026 (сняты были 11.09.2026); тесты — `test_calibration.py`, `test_analysis.py`, `test_journal.py`. Выпусков и апелляций нет: их ненадолго вернули 03.11.2026 и тем же днём сняли снова (решение владельца продукта — изменение рейтинга видно в карточке спортсмена); миграции на это нет. Ручки `no-show/` и `merge/` остались, хотя кнопок с карточки больше нет. **Удаление из рейтинга** ✳ (27.11.2026): `POST|DELETE /api/rating/<user_id>/remove/` (`RatingRemoveView`, `services.remove_profile` / `restore_profile`) — `RatingProfile.removed_at` (миграция `rating/0007`), строки журнала `remove` / `restore`; **`RatingProfile.objects` удалённых не видит** (`ListedProfiles`), полный набор — `all_objects` (он же `default_manager`/`base_manager`) — им пользуются карточка, `get_or_create_profile`, импорт и засев; тесты — `rating/tests/test_remove.py`, устройство — RATING.md 3.7.4. Страны СНГ в выборе региона ✳ (27.11.2026) — `regions.CIS`, `ATHLETE_REGIONS`. **Журнал `RatingEntry` — источник правды:** значение карточки всегда равно сумме неотменённых строк, поэтому откат протокола помечает строки отменёнными и пересобирает карточку, а не «вычитает обратно». Прежняя методика RTTF из прототипа удалена вместе с полем `User.rating`. Устройство целиком — [RATING.md](../RATING.md). Тесты — `pytest rating`. Загрузка рейтинг-листа федерации ✳ (03.11.2026): `manage.py import_rating_list men.xlsx u17.xlsx [--column rj|ri] [--wipe]` — пол по заголовку листа («мужчины», «женщины», «девушки»…; незнакомый — отказ), `--wipe` сносит турниры, карточки и учётки без ролей; ✳ (12.11.2026) колонки — по шапке (листы октября с «Nп»), зарубежные города (`FOREIGN`) — регионом становится город листа (✳ 14.11.2026, `regions.FOREIGN`: проходит проверку карточки, но не в выборе региона на экранах), `--update-regions` — проставить его пустым, дата раньше 1920 — «неизвестно», тот же человек сравнивается без учёта регистра, казахских букв, «ё» и порядка слов, `--dry-run` — отчёт без записи; тесты — `rating/tests/test_import_list.py`; разбор файлов — `docs/refs/reyting-list-2026-09-02.md`. Показательные данные: `manage.py seed_rating_demo --reset` (сносит и заведённое сквозными проверками — турниры и пользователей с «[e2e] » в названии); статусы активности: `manage.py refresh_activity` |
| `league` | ⚠ **Перенесён на сервер Next** ✳ (29.11.2026, `front/src/server/league`, [MIGRATION.md](../MIGRATION.md)); команда `seed_league_demo` — тоже там (`npm run manage`). Евразийская лига ✳ (19.11.2026, допущения ТЗ §4.10): правила-настройка `LeagueRules`, дивизионы, команды клубов с составом на сезон, туры со встречами по круговой, счёт командной встречи (Свейтлинг) и таблица с тай-брейками. Движок `engine.py` — по TDD, без базы. Расписание тура ✳ (19.11.2026) — `schedule.py` поверх чистой части `tournaments/schedule.py`; судьи стола тура (`LeagueTour.referees`, `TeamMatch.referee`) и расписание участникам (`participant_matches` → `my/`) ✳ (20.11.2026). Обзор сезона ✳ (21.11.2026): `services.tour_state` — состояние тура (`tour_list` у лиги в `seasons/<id>/`), показательный сезон — `manage.py seed_league_demo`. API — `/api/league/`. Устройство — [LEAGUE.md](../LEAGUE.md). Тесты — `pytest league` |
| `national` | ⚠ **Перенесён на сервер Next** ✳ (29.11.2026, `front/src/server/national`, [MIGRATION.md](../MIGRATION.md)); каталог УМО — `front/src/server/national/umo.catalog.json`; команда `seed_national_demo` — тоже там (`npm run manage`). Национальная команда ✳ (19.11.2026, роли 11, 19–22, личный тренер; рапорты — роль 12): состав с личными тренерами, медкарта (врач; остальным — допуск и ограничения нагрузки), спортивная карточка (только психологи), планы подготовки (личный тренер → согласование штабом, возврат с комментарием), календарь подготовки (`TrainingEvent`; сбор и старт плана — только из него), рапорты на командирование (`TravelReport` + история `ReportAction`, файл — через ручку с проверкой прав, в `MEDIA_ROOT`), история подготовки. Доска планов ✳ (21.11.2026): `board.py` (строки, состояние пункта), `GET plans/board/`, показательные данные — `manage.py seed_national_demo`. УМО ✳ (22.11.2026): каталог и расчёты — `umo.py` (чисто, без базы), осмотры `UmoExam` + `UmoValue`, ручки `members/<id>/umo/`, `umo/<id>/` — ведёт врач, штаб только читает (`can_read_umo`); снимки члена сборной (`avatar`, `figure`) — `members/<id>/images/<kind>/`, штаб. Права — `services.py`, экрану — `access`/`can_*` в ответах. API — `/api/national/`. Устройство — [NATIONAL.md](../NATIONAL.md). Тесты — `pytest national` |
| `scoreboard` | ⚠ **Перенесён на сервер Next** ✳ (29.11.2026, `front/src/server/scoreboard`, [MIGRATION.md](../MIGRATION.md)): код здесь остаётся, пока прод без базы у Next. Live score of a streamed table: one row per board, read by the OBS overlay, written by the operator's panel (`front/` → `/scoreboard`). Clients subscribe over SSE (`<key>/stream/`); the stream watches the row's `rev` because gunicorn's two processes share no memory. Holds the discipline (`mode` — single / doubles / team, set by the panel's top tab bar), serve (`first_server` — who served first this game; the current server is derived from the score), the pair's second name (`*_name2`), time-outs, cards, and the team tie's overall score with team names (`team_*`, on air above the players in `mode=team`). Optimistic concurrency on `rev`, ETag/304 on the snapshot GET. **An open stream holds a gunicorn thread** — `nixpacks.toml` runs 12 threads per worker for that. Has tests — `manage.py test scoreboard` |

## Auth
- JWT stored in `HttpOnly` cookies (`access_token`, `refresh_token`)
- `CookieJWTAuthentication` in `users/authentication.py` reads from cookie
- Three roles: `is_staff` (superuser), `ClubAdmin` (club-level), player
- **Роли по модели ТЗ** ✳ (10.09.2026): `users.Role` — «пользователь → роль → область»
  (`ROLE` в `diagrams/domain.d2`). Первая роль — председатель ГСК (`gsk_chairman`),
  проверка — `users/permissions.py` (`IsGskChairman`). Ему принадлежат правки рейтинга;
  `is_staff` без роли их больше не открывает.
- **Администратор федерации** ✳ (28.10.2026): `federation_admin` (роль 1, ROLES.md). Своих
  ручек нет: проходит `IsGskChairman` и получает `is_staff` + `is_superuser` (Django-админка).
  Заводит `manage.py create_federation_admin --email --name --password`; общая часть команд
  ролей — `users/management/commands/_role_account.py`. Кабинет на фронте — `/dashboard`.
- **Спортсмен и судья** ✳ (28.10.2026): `player`, `referee` — роли заведены, прав сверх входа нет,
  кабинет спортсмена (`/player`) ✳ (22.11.2026) — свой профиль и календарь турниров; член сборной читает
  свою карточку сборной (`national.services.is_self`: профиль, план, медкарта без диагнозов, УМО — без правки,
  спортивная карточка — нет; `GET /api/national/me/` → `member`); судья (`/referee`) видит календарь турниров,
  сведения о турнире и подаёт заявки на судейство (✳ 29.10.2026, `IsReferee`, раздел «Приём заявок
  судей» ниже); составы турниров ему не отдаются. Заводят `manage.py create_player` /
  `create_referee` (`--email --name --password`).
- **Штаб сборной** ✳ (19.11.2026): `national_head_coach`, `national_consultant`, `national_team_coach` (группа —
  `Role.age_group`, миграция `users/0011`), `national_doctor`, `national_psychologist`, `personal_coach`; заводят
  `manage.py create_national_head_coach` / `create_national_consultant` / `create_national_team_coach --age-group` /
  `create_national_doctor` / `create_national_psychologist` / `create_personal_coach` (`--email --name --password`).
  Права — `national/services.py`, [NATIONAL.md](../NATIONAL.md).
- **Администратор клуба** ✳ (19.11.2026, роль 13): `club_admin` — пропуск в кабинет `/club`; какие клубы он ведёт —
  `clubs.ClubAdmin`. Заводит `manage.py create_club_admin --email --name --password --club "Название"` (клуба нет —
  заведётся). Заявка команды клубом и решение федерации — `league/services.py` (`register_team`, `squad_refusal`,
  `decide_team`, `resubmit_team`), [LEAGUE.md](../LEAGUE.md) «Заявка клуба». Тесты — `league/tests/test_club.py`.
- **Аккаунты устройства** ✳ (19.11.2026): каждый вход (`_set_auth_cookies`) кладёт refresh-токен ещё и в httpOnly-куку
  `acct_<id>` на 30 дней; `POST /api/auth/switch/ {user_id}` (`SwitchAccountView`) делает аккаунт текущим без пароля,
  если кука жива и токен выдан именно ему, иначе 401; `logout/` снимает куку текущего аккаунта. Тесты —
  `users/tests/test_switch.py`.
- **Вход по почте и паролю — временный** (ТЗ §2): `POST /api/auth/login/email/`, только для
  пользователей с ролью. Председателя заводит `manage.py create_gsk_chairman --email --name
  --password`.
- ⚠ **Локальное окружение: `cryptography` 41.0.7, не 42.x.** Сборка 42.0.8 не грузится на
  Python 3.9.0 (`DLL load failed while importing _rust`), а через неё падает `import jwt` —
  то есть любой выпуск токена, любой удачный вход. В `requirements.txt` её нет (нужна
  библиотекам веб-пушей), на прод (Linux) не влияет. Поломка жила давно: тесты входили в
  обход токенов через `force_authenticate`, и выпуск токена не проверял никто.

## Key Models

### User (`users/models.py`)
- `id` (UUID), `phone` (USERNAME_FIELD), `name`, `email` (уникальна, может быть пустой —
  временный вход по почте и паролю, только для пользователей с ролью), `avatar`,
  `is_active`, `is_staff`, `created_at`; роли — `user.roles` (`users.Role`, см. «Auth»)
- Рейтинга на пользователе нет ✳ (10.09.2026): поле `rating` удалено вместе с методикой
  RTTF (миграция `0004_remove_user_rating`), значение живёт в `rating.RatingProfile`.
  `GET /api/auth/me/` по-прежнему отдаёт `rating` — строкой из карточки, `null`, если
  карточки нет (`users/serializers.py`)

### Club (`clubs/models.py`)
- `Club`: name, description, created_by
- `ClubAdmin`: club ↔ user M2M with added_by
- `ClubTable`: club-level physical tables (number, name, is_active)

### Tournament (`tournaments/models.py`)
- `format`: `single_elimination` | `group_playoff` | `manual` («Протокол вручную» ✳ 11.09.2026: сетки нет, участников и матчи вносит председатель ГСК через `rating/manual.py`; миграция `0017`)
- `games_to_win`: партий до победы в матче (default 3). Турнир вручную заводится с 2, 3, 4 или 5 (`rating/manual.py::GAMES_TO_WIN`; пять ✳ 16.09.2026 по замечанию федерации), и `manual.add_match` принимает только счёт «у победителя ровно N, у проигравшего меньше» ✳ 11.09.2026; миграция `0018`
- `age_categories` → `TournamentAgeCategory` ✳ 15.09.2026 (решение федерации, ТЗ §4.1): возрастная категория — `name` (≤ 80, можно пусто; тогда `label` — «ДД.ММ.ГГГГ — ДД.ММ.ГГГГ»), `born_from`, `born_to` (даты рождения, включительно), `order`. Несколько на турнир; заводятся в `rating/manual.py::create_tournament` одной транзакцией с турниром (обе даты обязательны, «от» ≤ «до», не больше `MAX_AGE_CATEGORIES` = 12 — предел наш). Участник в категорию не записывается — это фильтр ([RATING.md](../RATING.md), раздел 3.10); миграция `0019`
- `group_size`: players per group (default 4)
- `status`: `open` | `in_progress` | `finished`
- `referee_recruitment_open`, `referee_recruitment_until` ✳ 29.10.2026: приём заявок судей — переключатель и необязательный срок (день включительно); `referee_recruitment_active()` — идёт ли сегодня, сериализатор отдаёт все три; миграция `0020`
- `ends_at`, `city`, `venue`, `age_min`, `age_max` ✳ 29.10.2026: сведения о турнире — окончание (день), где, возраст участников в годах (пусто — без границы; отдельно от возрастных категорий протокола); миграция `0021`. Правка — `PATCH /api/tournaments/<pk>/update/` (`TournamentUpdateSerializer`): ещё `name`, `description`, `starts_at`, `format`, `group_size`, `games_to_win` (2–5), `level`, `is_rating`; окончание не раньше дня начала (сверяется и с новым началом из того же запроса), «от» не больше «до», возраст 1–99 (границы наши), формат после старта (не `open`, есть матчи или группы) и у протокола вручную не меняется. Правят `is_staff`, админ клуба турнира и ✳ председатель ГСК / администратор федерации. Тесты — `tournaments/tests/test_tournament_info.py`
- `region` ✳ 01.11.2026 (миграция `0025`, регион старых турниров выведен из города): регион и город — из справочника `tournaments/places.py` (`directory()`, `clean()`), `GET /api/tournaments/places/` (`AllowAny`) отдаёт его экрану. Регионы — `rating/regions.py`, города областей — **наш список** (QUESTIONS 5.23). `PATCH …/update/` принимает пару по справочнику; город без региона получает свой регион; город чужой области — 400. Неизменённый город, записанный строкой раньше, не проверяется. Сёл и районов нет — только область, село пишется в `venue`. Тесты — `tournaments/tests/test_places.py`
- `TournamentTable`: tournament-specific tables (pre-populated from ClubTable on create)
- `TournamentGroup`, `GroupParticipant`, `GroupMatch`: group stage models
- `Match`: bracket match with `loser_next`/`loser_next_slot` for consolation routing, `is_consolation` flag

### RatingProfile (`rating/models.py`)
- Рейтинговая карточка, одна на пользователя: значение, происхождение старта, счётчики, статус активности; для выборок — `sex`, `birth_year`, `region`
- `region` — **значение из закреплённого списка** ✳ 16.09.2026 (`rating/regions.py`): три города республиканского значения и семнадцать областей или пусто. Поле осталось `CharField`, а не ссылкой на справочник, и миграции не потребовало: проверка стоит в `services.create_athlete`, поэтому у карточек, заведённых раньше, прежние написания сохранились ([QUESTIONS.md](../QUESTIONS.md) 5.21, 5.22)
- `birth_date` ✳ 15.09.2026 (миграция `rating/0006`): по ней спортсмен сверяется с возрастной категорией соревнования (`rating/ages.py`). `services.create_athlete(birth_date=…)` принимает настоящую дату не раньше 1920 года (граница наша) и не позже сегодняшней и выводит из неё `birth_year`; один год без даты по-прежнему принимается. `POST /api/rating/athletes/` и `new` в участниках турнира принимают `birth_date`, сериализатор карточки его отдаёт

## Bracket Engine (`tournaments/bracket.py`)
- `generate_bracket(tournament)` — single elimination (for `single_elimination` format)
- `generate_group_bracket(tournament)` — creates round-robin groups
- `generate_all_places_bracket(tournament, players)` — full consolation bracket (all places determined, no elimination)
- `generate_playoff_from_groups(tournament)` — seeds players from groups into `generate_all_places_bracket`
- `advance_winner_and_loser(match, winner, loser)` — routes winner to next winners match AND loser to consolation match
- `auto_assign_table(match)` — assigns lowest free `TournamentTable` when match starts

## Состав турнира ✳ (28.10.2026)
- Судейская коллегия турнира — роли с областью «турнир» (`scope="tournament"`, `scope_id` — турнир), отдельной
  таблицы нет: `chief_referee` (главный судья), `deputy_chief_referee` (заместитель), `chief_secretary` (главный
  секретарь) — по одному на турнир, `referee` (судья стола) — сколько угодно; у человека в турнире одна должность
  (TZ, решение 28.10.2026). `roster.POSITIONS` — старшинство, в нём же порядок списка судей.
- `GET/PATCH/DELETE /api/tournaments/<pk>/referees/<user_id>/` — карточка судьи (должность здесь, другие турниры,
  где он судит), смена должности (`{"position"}`, занятую единственную — 400) и «убрать из коллегии турнира»
  (в других турнирах он остаётся).
- **Удалили турнир — роли в его области ушли тоже**: у роли нет внешнего ключа на турнир (`scope_id`), поэтому
  `tournaments/signals.py` (`post_delete`) сносит их сам; иначе у людей копились должности несуществующих турниров.
- `GET /api/auth/people/<id>/` ✳ (28.10.2026) — профиль человека: имя, почта, телефон, роли (у ролей турнира —
  `{id, name}` турнира). Телефон — персональные данные: только председатель ГСК и администратор федерации.
  Служебную метку вместо номера («feder-…», учётки по почте) отдаёт как `null`. Тесты — `users/tests/test_people.py`.
- Правила — `tournaments/roster.py` (`candidates`, `add_participant`, `add_referee`, `RosterError`), ручки
  только переводят их в HTTP. `GET /api/tournaments/<pk>/participants/` и `…/referees/` — тоже только
  председатель ГСК и администратор федерации ✳ (29.10.2026, решение владельца продукта: судье составы не
  видны; до этого — любой вошедший); `POST` туда же (`{"user_id"}`, у судей ещё `"position"`) и `GET …/candidates/?role=player|referee&q=` (учётки, которых в списке
  ещё нет; поиск по имени, почте, телефону; 20 строк) — председатель ГСК и администратор федерации
  (`IsGskChairman`). В завершённый турнир и в идущий плей-офф спортсмена не добавить, дубль — 400.
  В ответе состава у участника — `profile` ✳ (23.11.2026): регион, пол и год рождения из рейтинговой карточки
  (`null` — карточки нет), для «Лучших по рейтингу» на обзоре турнира; текущий рейтинг — `user.rating`.
  Тесты — `tournaments/tests/test_roster.py`, `test_referees.py`.

## Полномочия главного судьи и работа секретаря ✳ (24.11.2026)
- Flows/07–08, решения совещания 04.11.2026. Правила — `tournaments/authority.py`: держатель полномочий
  `Tournament.authority_holder` (пусто — главный судья), `authority_since`; передаёт только главный судья
  главному секретарю или заместителю своего турнира (`transfer`), вернуть — держатель или главный судья
  (`take_back`); держатель, снятый с должности, полномочий не держит. Журнал — `AuthorityLog`
  (`transfer` / `return`, кто, кому, когда). Миграция `0033`.
- `authority.can_run` — кто правит подтверждённый счёт (`scoring.correct`, `can_correct`): один человек; пока
  переданы, главному судье — 403. Итоговый протокол и завершение не переходят (остаются у главного судьи).
- Расписание: черновик собирают и правят главный судья и главный секретарь (`schedule.can_work`);
  `POST …/schedule/submit/` — секретарь передаёт черновик судье (`schedule_submitted_at`); любая правка
  (`build`, `move`, `edit_match`) отзывает переданное; `finalize` — только главный судья. В снимке — `can_finalize`,
  `submitted_at`, `can_submit`, `can_run`. Смотреть расписание может вся бригада (`authority.can_see`).
- `GET|POST /api/tournaments/<pk>/authority/` `{action: transfer, user_id}` | `{action: return}` — `AuthorityView`.
- Профиль судьи ✳ (24.11.2026): `GET /api/tournaments/referees/<user_id>/profile/` (`RefereeProfileView`,
  `roster.referee_profile`) — должности по турнирам, подтверждённые матчи судьёй стола, главным судьёй;
  председатель ГСК, администратор и сам судья. В составе судей у человека — `avatar`.
- Состав смотрит вся бригада: `GET …/participants/` и `GET …/referees/` пускают и секретаря с заместителем
  (`BrigadeReads`); добавить — по-прежнему нет.
- Чего нет: уведомления о передаче, передачи председателем ГСК при неявке главного судьи (flows/08 ⚠).
  Тесты — `tournaments/tests/test_authority.py`.

## Врач соревнований ✳ (22.11.2026)
- Роль `competition_doctor` (область «турнир», одна на турнир) — в `roster.POSITIONS`, но не в
  `REFEREE_POSITIONS` (на неё не подают заявку). Допуск участника — `TournamentParticipant.medical_*`,
  правила — `tournaments/medical.py` (действует, только если врач назначен; `schedule.build` берёт
  `medical.playing`). Ручка `GET|POST /api/tournaments/<id>/medical/`. Миграции `tournaments/0031`,
  `users/0013`. Устройство — [ADMISSION.md](../ADMISSION.md) «Допуск врача». Тесты — `test_medical.py`.

## Счёт судьёй стола ✳ (22.11.2026)
- Правила — `tournaments/scoring.py` (`my_matches`, `start`, `record_game`, `set_game` — правка сыгранной партии до подтверждения ✳ 23.11.2026, `undo_game`, `submit`, `correct`,
  `ScoringError` / `ScoringDenied`): матч группы ведёт судья, посаженный расписанием, по партиям (до 11, при 10 : 10 —
  до разрыва в два), подтверждает решённый матч; дальше правит только главный судья. Поля `GroupMatch.games`,
  `result_by`, `result_at` (миграция `0032`). У игрока в ответе — `region`, `sex`, `figure` (`people_extras`:
  рейтинговая карточка + фигура из профиля сборной — для табло). Ручки `GET /api/tournaments/my-table/`,
  `GET|POST /api/tournaments/<id>/group-matches/<match>/scoring/` `{action}`. Устройство — [ENGINE.md](../ENGINE.md)
  «Сделано: счёт судьёй стола». Тесты — `test_scoring.py`.

## Приём заявок судей ✳ (29.10.2026)
- Правила — `tournaments/recruitment.py` (`apply`, `withdraw`, `accept`, `reject`, `RecruitmentError`), модель —
  `RefereeApplication` (одна на судью и турнир: `positions` — отмеченные должности по старшинству `roster.POSITIONS`,
  `status` `pending | accepted | rejected`, назначенная `position`, `decided_by/at`). Ручки только переводят правила в HTTP.
- `PATCH /api/tournaments/<pk>/referee-recruitment/` `{open, until}` (`until: null` — без срока) — председатель ГСК и
  администратор федерации (`IsGskChairman`).
- `GET|POST|DELETE …/referee-applications/my/` — судья (`IsReferee`): своя заявка `{application: … | null}`, подать
  `{positions}`, отозвать (только без решения). Подать можно, пока приём идёт, хотя бы с одной должностью, если ты ещё не
  в коллегии турнира и ждущей заявки нет; после отказа (или снятия из коллегии) та же строка становится ждущей заново.
- `GET …/referee-applications/` и `POST …/referee-applications/<id>/accept/` `{position}` | `…/reject/` — председатель ГСК
  и администратор. Назначение — только на должность из заявки, через `roster.add_referee` в одной транзакции: занятая
  единственная должность даёт 400, и заявка остаётся ждущей.
- **Приём заявок игроков** ✳ (29.10.2026): `player_recruitment_open` (по умолчанию `True` — так записывались и до него,
  розданные ссылки не сломались) и `player_recruitment_until`, `Tournament.player_recruitment_active()` (общее правило —
  `models._active`); `PATCH …/player-recruitment/` `{open, until}` — тот же `RecruitmentView`, что у судей (`who` из
  адреса). Закрытый приём отбивает все три пути самозаписи: `participants/join/`, `join/<token>/`,
  `join/<token>/register/` — 400 «Приём заявок игроков закрыт.» (`PLAYERS_CLOSED`). Миграция `0022`.
- `DELETE …/participants/<id>/remove/` — ещё и председатель ГСК / администратор федерации ✳ (29.10.2026, карточка
  спортсмена); из начатого турнира по-прежнему 400.
- **Чего ещё нет:** резерва с очередью и авто-отказа по закрытию приёма (ТЗ §4.4, QUESTIONS 3.3), причины отказа,
  уведомлений о решении. Допуск к подаче по категории — раздел «Допуск заявки» ниже.
- Тесты — `tournaments/tests/test_recruitment.py`.

## Допуск заявки ✳ (19.11.2026)
- Пакет `tournaments/admission/` — устройство целиком в [ADMISSION.md](../ADMISSION.md). `apply()` — единственный
  путь заявки: заявитель разрешён турниром (`Tournament.applicant_kinds`) и у подающего его роль → `gate` (приём,
  статус, расписание) → спортсмен «его» и не в турнире → `checks.CHECKS` (возраст по категориям, `participant_limit`,
  `region_quota`). Всё или ничего, ошибки — списком по спортсменам.
- Заявители — реестр `admission/applicants.py` (`self`, `regional_head_coach`); новый — класс + строка в `REGISTRY`.
- Вид соревнования — `TournamentTemplate` (миграции `0028`, `0029` с засевом `main_start`, `eurasian_league`,
  `open`), правится в админке; `admission/templates.py::seed` копирует его значения в турнир при `POST /api/tournaments/`
  `{template}`. Командный вид — 400.
- Условия допуска замораживает первая заявка (`admission.locked`) — `TournamentUpdateSerializer._admission`.
- Пол и ценз ✳ (19.11.2026, миграция `0030`): `Tournament.sex` (`m`/`f`/пусто), `rating_min`/`rating_max` (включительно);
  проверки `checks.sex`, `checks.rating_cutoff`; кандидаты сужает `checks.eligible_profiles` (пол, ценз, возраст).
- Вид меняется в «Сведениях»: `PATCH …/update/ {template}` — новый засевает допуск заново, пустой снимает вид, тот же
  самый ничего не засевает; после первой заявки — 400.
- Роль `regional_head_coach` с областью `region` и полем `Role.region` (миграция `users/0009`), команда
  `create_regional_head_coach --region`. У участника — `entered_by`, `entered_as`.
- Ручки: `GET /api/tournaments/templates/` (виды для «Нового турнира», без командных), `GET /api/tournaments/applicants/`
  (реестр заявителей), `POST …/applications/` `{as, athlete_ids}` (порядок списка сохраняется — сверх квоты отказывают
  последним), `GET …/applications/candidates/?as=&q=`, `GET …/applications/mine/` (кого заявил я), `DELETE …/applications/<athlete_id>/`
  (отзыв своего, пока приём открыт — `admission.withdraw`); у турнира в ответе —
  `admission_locked`; три пути самозаписи
  идут через тот же `apply` (заявитель `self`).
- Тесты — `tournaments/tests/test_admission.py`.

## Расписание «группы + плей-офф» ✳ (30.10.2026)
- Правила — `tournaments/schedule.py`: чистая часть (`snake_split`, `round_robin_rounds`, `assign_slots`, `slot_time`) и
  операции с базой (`build`, `move`, `edit_match`, `finalize`, `snapshot`, `ScheduleError`). Устройство и чего ещё нет —
  [ENGINE.md](../ENGINE.md), «Сделано: расписание групп». Тесты — `test_schedule_engine.py` (TDD, без базы) и
  `test_schedule.py`.
- Поля: у турнира `schedule_status` (`none | draft | final`), `schedule_tables`, `schedule_match_minutes` (4 и 30 — наши),
  `schedule_days` ✳ (30.10.2026, миграция `0024`; прежние `schedule_day_start/end` переведены в дни по датам матчей) —
  `[{date, start, end}]` по порядку дат, у каждого дня свои часы; у `GroupMatch` — `round_number`, `scheduled_at`,
  `referee` (судья стола). Миграция `0023`.
- `GET /api/tournaments/<pk>/schedule/` — главному судье турнира, председателю ГСК и администратору (`can_edit` — только
  главному судье, пока не отправлено); `POST …/schedule/build/` `{tables, match_minutes, days: [{date, start, end}]}` (без `days` — даты
  турнира, 10:00–18:00; не поместились — 400 с числами),
  `…/move/` `{user_id, group_id}`, `…/finalize/`, `PATCH …/schedule/matches/<id>/` `{referee_id, table, scheduled_at}` —
  **только главный судья** (решение владельца продукта; администратору — 403). Отправленное — 400 на любую правку.
- **Главный судья ведёт и состав, и сведения своего турнира**: `IsGskChairmanOrChief` (`views.py`) пускает его к
  `participants/` (смотреть, добавить), `candidates/?role=player`, `participants/<id>/remove/` и `update/`. Судей ему не
  добавить (`candidates/?role=referee` — 403). После отправки расписания состав не меняется ни у кого:
  `roster.add_participant` и самозапись — 400 «Расписание отправлено — состав не меняется.»
- В ответе расписания у матча — `score1`, `score2`, `winner`, `is_walkover`; у игрока группы — `standing`
  (`place`, `points`, `wins`, `losses`, `diff`): место — по очкам, победам, разнице партий (тай-брейка по личной
  встрече нет, ENGINE.md).
- В ответе расписания — `playoff` ✳ (30.10.2026): карта плей-офф по итогам групп (`tournaments/playoff.py`):
  `{advance, rounds, matches: [{round, slot, a, b}]}`, сторона — `{label: "A1", player}` или `null` (пропуск круга /
  ещё не определён). Двое из группы — наше значение (QUESTIONS 10.2); посев и инварианты — ENGINE.md, «Карта плей-офф».
- `GET /api/auth/me/` у ролей отдаёт `scope_id` ✳ (30.10.2026): у ролей турнира — какого (кабинет главного судьи).
- **Результаты без расписания** ✳ (03.11.2026): `tournaments/manual_results.py`, поле `results_mode` (`""` | `manual`, миграция `0026`).
  `POST …/schedule/manual/` `{on}`, `POST …/schedule/manual/matches/` `{a, b, score_a, score_b}`, `DELETE …/manual/matches/<id>/` —
  главный судья, председатель ГСК, администратор (`ManualResultsView`). После первого матча `schedule.build` — 400. Матч — `Match`
  круга 1, сыгранный. В снимке расписания — `mode`, `can_manual`, `can_build`, `manual_matches`, `players`, `games_to_win`.
  `POST …/schedule/manual/finish/` — завершить турнир и пересчитать рейтинг (`apply_tournament`); дальше матчи не меняются;
  в снимке — `can_finish`, `tournament_status`, `rating_changes`.
  Итог без счёта ✳ (27.11.2026): `{a, b, winner}` вместо партий — матч без счёта, в рейтинг не идёт; у матча в снимке `rated`.
  `POST …/schedule/manual/unfinish/` ✳ (12.11.2026) — вернуть из завершённых **только последний завершённый турнир**
  (`Tournament.finished_at`, миграция `0027`; ставят все три пути завершения): рейтинг откатывается
  (`revert_tournament`), турнир снова `in_progress`; отказ — если после него у участников были другие строки рейтинга
  (`protocol_block_reason`). В снимке — `can_unfinish`.
  Тесты — `tournaments/tests/test_manual_results.py`.

## Permissions
- `_can_manage_tournament(user, tournament)` — True if `is_staff` OR `ClubAdmin` of tournament's club
- `_can_create_tournament(user, club)` — True if `is_staff` OR `ClubAdmin` of that club OR ✳ (03.11.2026) председатель ГСК / администратор федерации (`has_role`); тесты — `tournaments/tests/test_tournament_create.py`

## Key Endpoints
```
POST /api/auth/login/         → sets JWT cookies
GET  /api/auth/me/            → current user (includes club_ids_admin, rating)
GET  /api/clubs/              → all clubs
GET  /api/clubs/my/           → clubs where user is admin
GET  /api/tournaments/        → list (filterable by ?club_id=)
POST /api/tournaments/<pk>/start/        → starts bracket or group stage
POST /api/tournaments/<pk>/playoff/      → generates all-places playoff from groups
GET  /api/tournaments/<pk>/groups/       → group stage data
POST /api/tournaments/<pk>/groups/<gid>/matches/<mid>/score/  → submit group score
PATCH /api/tournaments/<pk>/groups/<gid>/matches/<mid>/table/ → assign table to group match
PATCH /api/tournaments/<pk>/matches/<mid>/table/              → assign table to bracket match
POST /api/tournaments/<pk>/matches/<mid>/score/               → submit bracket score
```

## Important Conventions
- Club table numbers must be unique per club; tournament table numbers unique per tournament
- Table assignment validates no other in-progress match (group or bracket) uses that table
- Group match status: `pending` → `in_progress` (on table assign) → `finished` (on score submit)
- Bracket match status same pattern; `advance_winner_and_loser` auto-starts next matches
- `GroupMatch` initial status is always `pending` (not `in_progress`)
