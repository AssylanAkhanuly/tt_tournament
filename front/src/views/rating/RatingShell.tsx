'use client';

/* Оболочка экранов рейтинга — из кита, а не своя ✳ (10.09.2026, решение
   владельца продукта: дизайн брать из Storybook).

   Две оболочки, как в макетах:
   - гость — публичный сайт (Э0.4): шапка с разделами и «Войти», без бокового
     меню. Роли нет — это отсутствие роли (ТЗ §3);
   - председатель ГСК после входа — `AppShell` ✳ (28.10.2026, HeroUI +
     Tailwind, общая с кабинетами администратора и судьи); на телефоне ✳
     (23.11.2026) — та же оболочка с плавающей панелью вкладок, прежний
     `PhoneChrome` из кита снят.

   В меню председателя только те разделы, что есть в приложении. Разделы его
   кабинета из макета (панель, соревнования, судьи…) появятся вместе с
   экранами — пустые пункты сейчас вели бы в никуда.

   Ни пояснений под заголовком, ни плашек, ни ссылки «назад» ✳ (10.09.2026,
   решение владельца продукта): между разделами ведут меню роли и шапка сайта. */

import { Button } from '@heroui/react';
import { BarChart3, CalendarDays, LogIn, ScrollText, SlidersHorizontal, Trophy } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import type { ReactNode } from 'react';

import { useSession, workspacesOf } from '@/entities/session';
import { FullScreen, SiteHeader } from '@/shared/kit/app';
import { useInSiteFrame } from '@/shared/lib/siteFrame';
import { AppShell, type ShellSubItem } from '@/widgets/app-shell';
import { mvpOnly } from '@/shared/config/mvp';

/** Разделы кабинета председателя. «Выпуски», «Апелляции», «Журнал» и
    «Калибровка» сняты ✳ (11.09.2026); «Журнал» и «Калибровка» возвращены в
    новом виде ✳ (03.11.2026), выпусков и апелляций нет — изменение рейтинга
    видно на карточке спортсмена; «Турниры» сняты ✳ (28.10.2026): решения
    владельца продукта. */
/** Раздел меню: подпись, адрес, значок и — по желанию — подпункты (`ShellSubItem`). */
export type RatingNavItem = [string, string, ReactNode, ShellSubItem[]?];

/* Адреса — под кабинетом `/gsk` ✳ (24.11.2026, решение владельца продукта:
   «как у остальных ролей» — `/dashboard`, `/chief`, `/coach`…). Прежние
   `/rating/journal`, `/rating/calibration`, `/calendar` перенаправляются
   (`next.config.ts`); `/rating` и карточка `/rating/<id>` — публичные. */
const FULL_NAV: RatingNavItem[] = [
  ['Рейтинг игроков', '/gsk', <BarChart3 size={16} key="r" />],
  ['Журнал', '/gsk/journal', <ScrollText size={16} key="j" />],
  ['Калибровка', '/gsk/calibration', <SlidersHorizontal size={16} key="k" />],
  // Тот же раздел, что главная у администратора федерации ✳ (28.10.2026).
  ['Календарь', '/gsk/calendar', <CalendarDays size={16} key="c" />],
  // Рейтинг судей по Положению ✳ (07.12.2026, TZ.md §7.2; REFEREES.md «Рейтинг судей»). «Судьи» (реестр) и
  // «Документы» из меню сняты ✳ (08.12.2026, просьба владельца продукта): судьи — в рейтинге, строка ведёт в
  // карточку; страницы `/gsk/referees` и `/gsk/documents` остались по адресу.
  ['Рейтинг судей', '/gsk/referee-rating', <Trophy size={16} key="t" />],
];

/** В MVP у ГСК — только «Календарь» (и турниры из него) ✳ 21.12.2026. */
const NAV = mvpOnly(FULL_NAV, ([label]) => label === 'Календарь');

/** Второстепенные разделы: на телефоне — в «Меню», а не во вкладках ✳ (23.11.2026). */
const SECONDARY = new Set(['Журнал', 'Калибровка']);

/** Подписи разделов в полосе вкладок телефона — одним словом. */
const TAB: Record<string, string> = { 'Рейтинг игроков': 'Рейтинг' };

/** Разделы публичного сайта, которые уже есть. Главной нет ✳ (11.09.2026):
    корень ведёт на вход. Календарь и новости — позже. */
const SITE: [string, string][] = [['Рейтинги', '/rating']];

export function RatingShell({
  title,
  active = 'Рейтинг игроков',
  actions,
  bleed,
  nav = NAV,
  sub,
  context,
  home = '/gsk/calendar',
  sections,
  section,
  plain = false,
  children,
}: {
  /** Заголовок — только когда он и есть содержание (имя спортсмена). */
  title?: string;
  /** Активный раздел в меню председателя. */
  active?: string;
  /** Главные кнопки экрана — полоса внизу рабочей области (только председателю). */
  actions?: ReactNode;
  /** Содержимое на всю рабочую область без полей (лист, карточка, календарь). */
  bleed?: boolean;
  /** Свои разделы вместо разделов кабинета — внутри турнира: [подпись, адрес, значок]. */
  nav?: RatingNavItem[];
  /** Подпункты активного раздела (вид экрана: «Месяц», «Таблица») ✳ 30.10.2026. */
  sub?: ShellSubItem[];
  /** Шапка сайдбара над разделами. */
  context?: ReactNode;
  /** Куда ведёт знак в шапке — календарь турниров председателя. */
  home?: string;
  /** Страница внутри кабинета (сезон, лига, тур Лиги) ✳ (30.11.2026): разделы
   *  вкладками под заголовком, сайдбар остаётся разделами кабинета (как
   *  `sections` у `RoleShell`); `sub` тогда — виды выбранной вкладки. */
  sections?: { label: string; href: string; dot?: boolean; disabled?: boolean }[];
  section?: string;
  /** На сайте — без своей подложки (лист рейтинга). */
  plain?: boolean;
  children: ReactNode;
}) {
  const router = useRouter();
  const path = usePathname() || '/rating';
  const { user, loading, isGskChairman, signOut } = useSession();
  const inSite = useInSiteFrame();

  // Рамка сайта ✳ (03.12.2026, SITE.md): шапку и подвал сайта положил макет маршрута (`app/rating/layout.tsx`),
  // здесь — только тело. С 04.12.2026 — для всех, вошедших тоже, и сессию не ждёт (решение владельца продукта:
  // «гость платформы не видит, в неё — только через вход»); тело — на всю ширину, без своей шапки; страница прокручивается целиком, как остальные страницы сайта.
  if (inSite) {
    return (
      // ✳ 20.12.2026 — новый вид сайта: лист (`plain`) лежит прямо на странице, карточка спортсмена — белой карточкой.
      <div className={plain ? 'flex flex-col' : 'mx-3 mt-4 flex flex-col overflow-hidden rounded-[1.75rem] bg-white text-neutral-900 md:mx-8 md:mt-6'} data-testid="rating-site-body">
        {title && <h1 className="mx-auto w-full max-w-7xl px-4 pt-6 pb-4 text-xl font-semibold tracking-tight md:px-8">{title}</h1>}
        {children}
      </div>
    );
  }

  // Пока сессия не известна — никакой оболочки ✳ (11.09.2026). Иначе председатель
  // сначала видел шапку сайта, потом страница пересобиралась в его оболочку, и
  // всё, что он успел открыть (выпадающий список, диалог), закрывалось: дерево под
  // оболочкой монтировалось заново. Ответ сессии быстрый, пустой кадр короче
  // вспышки чужой шапки.
  if (loading) return <FullScreen>{null}</FullScreen>;

  if (user && isGskChairman) {
    const onNavigate = (label: string) => {
      const href = nav.find(([l]) => l === label)?.[1];
      if (href) router.push(href);
    };

    // Одна оболочка на десктопе и телефоне ✳ (23.11.2026, решение владельца
    // продукта: «панель вкладок — один компонент для всех»): `AppShell`, как у
    // остальных кабинетов; на телефоне — плавающая панель вкладок с «Профилем».
    return (
      <AppShell
        role={{ title: 'Председатель ГСК' }}
        roles={workspacesOf(user)}
        addRoleHref={!user.roles.some((r) => r.kind === 'referee') ? '/account/role?as=referee' : !user.roles.some((r) => r.kind === 'player') ? '/account/role?as=player' : undefined}
        person={{ name: user.name, email: user.email, avatar: user.avatar }}
        nav={nav.map(([label, , icon, children]) => ({
          label,
          short: TAB[label],
          secondary: SECONDARY.has(label),
          icon,
          children: label === active && sub && !sections ? sub : children,
        }))}
        tabs={sections?.map((s) => ({ label: s.label, href: s.href, dot: s.dot, disabled: s.disabled, active: s.label === section, views: s.label === section ? sub : undefined }))}
        active={active}
        title={title}
        actions={actions}
        bleed={bleed}
        context={context}
        home={home}
        onNavigate={onNavigate}
        onOpen={(href) => router.push(href)}
        onSwitchRole={(to) => router.push(to)}
        onSignOut={() => void signOut()}
      >
        {children}
      </AppShell>
    );
  }

  return (
    <FullScreen>
      <SiteHeader
        items={SITE.map(([t, href]) => ({ t, onPick: () => router.push(href) }))}
        active="Рейтинги"
        right={
          loading ? null : (
            <Button
              size="sm"
              variant="primary"
              data-testid="login-link"
              onPress={() => router.push('/login?next=' + encodeURIComponent(path))}
            >
              <LogIn size={14} /> Войти
            </Button>
          )
        }
      />
      {/* На всю ширину без полей ✳ (03.11.2026) — как у председателя: лист и
          карточка спортсмена у гостя тоже без обёрток. */}
      {bleed ? (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          {title && <h1 className="px-6 pb-4 pt-5 text-xl font-semibold tracking-tight">{title}</h1>}
          {children}
        </div>
      ) : (
      <div className="min-h-0 flex-1 overflow-auto px-4 pb-6 md:px-6 [&>*]:shrink-0">
        {title ? (
          <h1 className="pb-4 pt-5 text-xl font-semibold tracking-tight">{title}</h1>
        ) : (
          <div className="pt-5" />
        )}
        {children}
      </div>
      )}
    </FullScreen>
  );
}
