'use client';

/* Оболочка рабочего места роли на десктопе ✳ (28.10.2026) — HeroUI + Tailwind.

   Первая оболочка по правилу «новое — на HeroUI и Tailwind, без своего кита»
   (решение владельца продукта): вместо `AppChrome` из `@/shared/kit/app`.
   Устройство то же — шапка, слева разделы и человек внизу, справа
   рабочая область с полосой главных кнопок, — но меню человека и смена роли
   собраны на `Dropdown` из HeroUI: вложенное меню, клавиатура, закрытие по
   клику мимо и Esc — из библиотеки, а не руками.

   Меню человека открывается справа от карточки; первая строка — роль, в
   которой работают, она раскрывает вложенное меню с ролями человека.
   Подписей-заголовков в меню нет (решение владельца продукта, 28.10.2026). */

import { Avatar, Button, Chip, Dropdown, Label, Modal, Separator, Tooltip, useOverlayState } from '@heroui/react';
import { Check, ChevronDown, ChevronLeft, ChevronRight, ChevronsUpDown, LogOut, Plus, User } from 'lucide-react';
import { createContext, useContext, useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import Link from 'next/link';

import { PageFooterSlot } from '@/shared/ui/PageFooter';

import { useNarrow } from '@/shared/kit/app';
import { ModalSheet } from '@/shared/ui/ModalSheet';

/** Квадратный знак QTT — значок приложения (`app/icon.svg`, Next отдаёт его по `/icon.svg`). */
const MARK = '/icon.svg';

/* Пункт меню: выбранный — белая плашка на подложке сайдбара, остальные —
   приглушённый текст. Цвета — токены оболочки (`--shell-*` во входе
   Tailwind), не шкалы. (Таблетка акцента 06.12.2026 — только у вкладок страницы; у сайдбара её сняли.) */
const ACTIVE = 'border border-shell-line bg-shell-active text-shell-active-ink shadow-xs';
const IDLE = 'border border-transparent text-shell-muted hover:bg-shell-side-hover hover:text-shell-ink';

/** Один радиус у карточки человека, меню и строк меню. */
const RADIUS = 'rounded-xl';

/** Вложенный пункт раздела ✳ (30.10.2026, решение владельца продукта): вместо
 *  вкладок на экране — подпункты в сайдбаре («Судьи» → «Состав», «Заявки»).
 *  Какой выбран, решает экран (он знает адрес); значок — число (ждут решения). */
export type ShellSubItem = { label: string; href: string; active?: boolean; badge?: number; icon?: ReactNode; disabled?: boolean };
/** Пункт меню: `group` — заголовок группы над ним (как «Operations» в
 *  образце Visitly), `badge` — красный счётчик справа. */
/** `short` — подпись во вкладке панели телефона, когда полная не помещается («Рейтинг игроков» → «Рейтинг»). */
/** `secondary` — на телефоне раздел не во вкладках, а в «Меню» (журнал, калибровка). */
export type ShellNavItem = { label: string; short?: string; icon?: ReactNode; children?: ShellSubItem[]; group?: string; badge?: number; secondary?: boolean;
  /** Жёлтая точка в углу — в разделе ждут действия смотрящего ✳ (01.12.2026). */
  dot?: boolean;
  /** Вкладка страницы неактивна ✳ (09.12.2026): «Столы» турнира без расписания. */
  disabled?: boolean };
export type ShellRole = { title: string; to: string };
/** Вкладка страницы ✳ (21.11.2026): разделы страницы (турнира, сезона, лиги,
 *  тура) — вкладками под заголовком, а не в сайдбаре; у выбранной — её виды
 *  («Матчи · День») справа в той же полосе. */
export type ShellTab = { label: string; href: string; icon?: ReactNode; active?: boolean; views?: ShellSubItem[]; dot?: boolean; disabled?: boolean };

/** Вкладки страницы на телефоне — внутри экрана ✳ (24.11.2026, решение владельца
 *  продукта: на «Сведениях» турнира вкладки встают в шапку экрана вместо
 *  чипов, а полосы вкладок над экраном нет). Экран зовёт `usePageTabs(true)`:
 *  получает вкладки и переход, оболочка на телефоне полосу не рисует. */
type PageTabs = { tabs: ShellTab[]; open: (href: string) => void; claim: (on: boolean) => void };
const PageTabsContext = createContext<PageTabs | null>(null);

/** Угол страницы ✳ (30.11.2026, решение владельца продукта: «⋯» турнира — справа вверху, у заголовка): место
 *  справа в строке заголовка, куда экран кладёт свои кнопки (`PageCorner`). Оболочка держит элемент-место,
 *  экран рисует в него порталом — так кнопки экрана живут в его же состоянии. */
const PageCornerContext = createContext<HTMLElement | null>(null);
/** Левый угол ✳ (30.12.2026, просьба владельца продукта: «Фильтры» сезона — слева вверху) — в строке вкладок. */
const PageCornerLeftContext = createContext<HTMLElement | null>(null);

/** Положить кнопки в правый верхний угол страницы, в строку заголовка; без заголовка (или вне оболочки) —
 *  не рисуются. */
export function PageCorner({ children, side = 'right' }: { children: ReactNode; side?: 'left' | 'right' }) {
  const right = useContext(PageCornerContext);
  const left = useContext(PageCornerLeftContext);
  const slot = side === 'left' ? left : right;
  return slot ? createPortal(children, slot) : null;
}

export function usePageTabs(take: boolean) {
  const ctx = useContext(PageTabsContext);
  const claim = ctx?.claim;
  useEffect(() => {
    if (!take || !claim) return;
    claim(true);
    return () => claim(false);
  }, [take, claim]);
  return ctx ? { tabs: ctx.tabs, open: ctx.open } : { tabs: [] as ShellTab[], open: () => {} };
}

export function AppShell({
  role,
  roles,
  person,
  nav,
  active,
  title,
  back,
  profileHref,
  account,
  accountBanner,
  accountAvatar,
  accountLinks,
  accountMenu,
  menuPage,
  floatActions,
  notice,
  onOpenMenu,
  actions,
  bleed = false,
  canvas = false,
  phoneBare = false,
  context,
  home,
  tabs,
  onNavigate,
  onOpen,
  onSwitchRole,
  addRoleHref,
  onSignOut,
  children,
}: {
  /** Роль, в которой работают сейчас: первая строка меню человека. Отдельной
   *  карточки роли в сайдбаре нет (решение владельца продукта, 28.10.2026). */
  role: { title: string };
  /** Роли человека с кабинетом в приложении — для вложенного меню смены роли. */
  roles: ShellRole[];
  person: { name: string; email?: string | null; avatar?: string | null };
  nav: ShellNavItem[];
  /** Активный раздел. */
  active?: string;
  /** Заголовок — только когда он и есть содержание (имя спортсмена). */
  title?: string;
  /** «Назад» перед заголовком страницы ✳ (22.11.2026): подпись — в подсказке
   *  и `aria-label`, щелчок — куда вернуться. */
  back?: { label: string; onPress: () => void };
  /** «Профиль» в меню человека ведёт на страницу (кабинет спортсмена — свой
   *  профиль ✳ 22.11.2026); нет — окно с именем и ролями. */
  profileHref?: string;
  /** Цифры человека на «Меню» телефона ✳ (13.12.2026) — например, рейтинг, матчи и победы спортсмена. */
  account?: ReactNode;
  /** Баннер карточки человека на «Меню» ✳ (13.12.2026) — у спортсмена фигура (или контур-заглушка) на градиенте бренда. */
  accountBanner?: ReactNode;
  /** Кнопка у аватара на «Меню» ✳ (13.12.2026) — сменить фото. */
  accountAvatar?: ReactNode;
  /** Страницы профиля строками на «Меню» ✳ (13.12.2026) — у спортсмена блоки профиля, каждый своей страницей (`AccountLinks`). */
  accountLinks?: ReactNode;
  /** Разделы человека — секциями меню под карточкой человека в сайдбаре (компьютер) ✳ 16.12.2026: свои `Dropdown.Section`. */
  accountMenu?: ReactNode;
  /** «Меню» — своя страница `/menu` ✳ (13.12.2026, просьба владельца продукта): оболочка рисует её вместо содержимого. */
  menuPage?: boolean;
  /** Полоса действий плавает поверх содержимого справа внизу стеклянной плашкой, а не полосой под областью ✳ (17.12.2026). */
  floatActions?: boolean;
  /** Полоса над рабочей областью, на каждой странице кабинета ✳ (20.12.2026) — «профиль не подтверждён» спортсмена. */
  notice?: ReactNode;
  /** Вкладка «Меню» ведёт на страницу; нет — открывает её на месте, как раньше. */
  onOpenMenu?: () => void;
  /** Шапка сайдбара над разделами: где человек сейчас (страница турнира —
   *  «← Все турниры», название и дата). Нет — разделы сразу. */
  context?: ReactNode;
  /** Куда ведёт знак QTT в шапке ✳ (19.11.2026, решение владельца продукта):
   *  с ним из турнира возвращаются к списку турниров кабинета — «← Все
   *  турниры» в сайдбаре больше нет. Пусто — знак не ссылка. */
  home?: string;
  /** Разделы страницы вкладками под заголовком. */
  tabs?: ShellTab[];
  /** Содержимое на всю рабочую область — без полей и общей прокрутки:
   *  экран сам раскладывается по высоте (календарь). */
  bleed?: boolean;
  /** Серая подложка всей рабочей области вместе с шапкой страницы ✳ (06.12.2026): для страниц из карточек (профиль, осмотр). */
  canvas?: boolean;
  /** Телефон без шапки кабинета (знак, человек, разделы) ✳ (23.11.2026):
   *  экран сам рисует возврат — табло судьи стола. */
  phoneBare?: boolean;
  /** Главные кнопки экрана: полоса внизу рабочей области. */
  actions?: ReactNode;
  onNavigate: (label: string) => void;
  /** Подпункт раздела — переход по его адресу. */
  onOpen?: (href: string) => void;
  onSwitchRole: (to: string) => void;
  /** «+ Добавить роль» в «Работать как» ✳ 21.12.2026: адрес регистрации недостающей роли (спортсмен или судья); нет — пункта нет. */
  addRoleHref?: string;
  onSignOut: () => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const profile = useOverlayState();
  const openProfile = profileHref ? () => onOpen?.(profileHref) : profile.open;
  const narrow = useNarrow();
  // Телефон: «Профиль» в панели вкладок открывает страницу аккаунта на месте содержимого.
  const [accountLocal, setAccountPage] = useState(false);
  const accountPage = menuPage || accountLocal;
  // Экран забрал вкладки себе (`usePageTabs`) — на телефоне полосы над ним нет.
  const [tabsTaken, setTabsTaken] = useState(false);
  const [corner, setCorner] = useState<HTMLDivElement | null>(null);
  const [cornerLeft, setCornerLeft] = useState<HTMLDivElement | null>(null);
  const [footer, setFooter] = useState<HTMLDivElement | null>(null);
  const [pageTabs] = useState(() => ({ claim: setTabsTaken }));
  // Телефон: виды текущего раздела (подпункты сайдбара) — над содержимым.
  const phoneViews = nav.find((n) => n.label === active)?.children;
  const tabBar = narrow && !phoneBare;
  // Телефон, страница раздела («назад» и заголовок без вкладок): шапка тёмно-синяя, цвета бренда ✳ 31.12.2026 (просьба владельца продукта).
  const brandHead = narrow && !!back && !tabs?.length && !canvas;
  // Панель вкладок — не больше четырёх ✳ (23.11.2026, решения владельца продукта):
  // главные разделы (до трёх) и «Меню»; второстепенные (`secondary`) и лишние — в «Меню».
  const tabs3 = nav.filter((n) => !n.secondary).slice(0, 3);
  const more = nav.filter((n) => !tabs3.includes(n));
  const menuLit = accountPage || more.some((n) => n.label === active);
  // Разделы с подпунктами складываются и раскрываются ✳ (30.10.2026, решение
  // владельца продукта). Тот, где человек сейчас, раскрыт, пока его не сложили;
  // прочие сложены, пока их не раскрыли. Помним только сделанное руками.
  const [flipped, setFlipped] = useState<Set<string>>(() => new Set());
  const isOpen = (label: string) => (label === active) !== flipped.has(label);
  const toggle = (label: string) =>
    setFlipped((f) => {
      const next = new Set(f);
      if (next.has(label)) next.delete(label);
      else next.add(label);
      return next;
    });

  // Вкладки страницы — таблетками в светлой полосе, выбранная залита акцентом ✳ (06.12.2026).
  // Заголовка над вкладками нет нигде ✳ (07.12.2026, просьба владельца продукта): название страницы (турнира, сезона,
  // тура) — во вкладке браузера и в содержимом, а не строкой над вкладками. Страница без вкладок — с заголовком, как была.
  const heading = tabs?.length ? undefined : title;
  const inlineTabs = heading === undefined && !!back && !!tabs?.length && !tabs.find((t) => t.active)?.views;
  // Вкладки без заголовка плавают над содержимым на десктопе ✳ (07.12.2026, просьба владельца продукта:
  // «все вкладки плавающие»): шапка — прозрачный слой, как на серой подложке (`canvas`), содержимое
  // прокручивается под ней. Отступ сверху — по живой высоте шапки: в ней бывают вкладки, виды и «назад».
  const floating = !canvas && !narrow && !!tabs?.length && heading === undefined;
  // Виды выбранной вкладки на десктопе — плавающей колонкой значков слева, подпись — подсказкой ✳ (07.12.2026,
  // просьба владельца продукта). На телефоне — по-прежнему строкой под вкладками.
  const railViews = !narrow && !(narrow && tabsTaken) ? tabs?.find((t) => t.active)?.views : undefined;
  const [headerEl, setHeaderEl] = useState<HTMLElement | null>(null);
  const [headerH, setHeaderH] = useState(0);
  useEffect(() => {
    if (!floating || !headerEl) return;
    const ro = new ResizeObserver(() => setHeaderH(headerEl.offsetHeight));
    ro.observe(headerEl);
    return () => ro.disconnect();
  }, [floating, headerEl]);
  const tabsNav = tabs?.length ? (
      <nav className="flex max-w-full gap-1 overflow-x-auto rounded-full bg-shell-page p-1 shadow-xs ring-1 ring-shell-line [scrollbar-width:none]" aria-label="Вкладки страницы">
        {tabs.map((t) => (
          <button
            key={t.href}
            type="button"
            aria-current={t.active || undefined}
            disabled={t.disabled && !t.active}
            onClick={() => onOpen?.(t.href)}
            className={
              'relative flex h-9 shrink-0 items-center gap-2 rounded-full px-4 text-[14px] font-medium [&_svg]:size-4 ' +
              (t.active
                ? 'bg-shell-pick text-shell-pick-ink shadow-sm'
                : t.disabled
                  ? 'cursor-not-allowed text-shell-faint opacity-50'
                  : 'text-shell-muted hover:bg-shell-active hover:text-shell-ink')
            }
            data-dot={t.dot || undefined}
          >
            {t.icon}
            {t.label}
            {t.dot && <span aria-label="ждёт действия" className="absolute top-1.5 right-1.5 size-2 rounded-full bg-amber-400 ring-2 ring-white" data-testid="tab-dot" />}
          </button>
        ))}
      </nav>
  ) : null;

  return (
    <PageTabsContext.Provider value={{ tabs: tabs ?? [], open: (href) => onOpen?.(href), claim: pageTabs.claim }}>
    <PageCornerContext.Provider value={corner}>
    <PageCornerLeftContext.Provider value={cornerLeft}>
    <PageFooterSlot value={footer}>
    {/* `hero-scope` — локальный сброс вместо preflight; `relative` — диалоги
        рабочей области рисуются абсолютным слоем внутри. */}
    <div
      className="hero-scope relative isolate flex h-screen w-full flex-col overflow-hidden bg-(--bg) font-[family-name:var(--font)] text-shell-ink"
      data-theme="light"
    >
      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        {/* Телефон: шапки нет ✳ (23.11.2026, решение владельца продукта) — разделы
            и человек в плавающей панели вкладок внизу. */}
        {/* Сайдбар — три отдельных белых блока на песочном ✳ 21.12.2026 (до того — стеклянные над узором): карточка рабочего
            места, меню, карточка человека. */}
        <aside className="flex w-60 shrink-0 flex-col gap-3 max-md:hidden md:m-3 md:mr-0">
          {/* Верх сайдбара ✳ (21.11.2026, образец Visitly): карточка рабочего
              места — знак, «ФНТ РК», роль; ⇅ — смена роли. Карточка ведёт на
              уровень выше (`home`). Поиска нет ✳ (21.11.2026, решение владельца продукта). */}
          <div className="flex shrink-0 items-center gap-1 rounded-3xl glass p-2.5">
            <a
              href={home ?? '#'}
              onClick={(e) => {
                e.preventDefault();
                if (home) onOpen?.(home);
              }}
              aria-label="Турниры"
              className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-0.5"
              data-testid="home-link"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={MARK} alt="QTT" className="size-7 shrink-0 rounded-md" />
              <span className="flex min-w-0 flex-col leading-tight">
                <span className="truncate text-[13px] font-semibold text-shell-ink">ФНТ РК</span>
                <span className="truncate text-[11px] text-shell-muted">{role.title}</span>
              </span>
            </a>
            {(roles.length > 1 || addRoleHref) && (
              <Dropdown>
                <Dropdown.Trigger aria-label="Сменить роль" className="grid size-7 shrink-0 place-items-center rounded-md text-shell-faint hover:bg-shell-side-hover" data-testid="workspace-switch">
                  <ChevronsUpDown size={14} />
                </Dropdown.Trigger>
                <Dropdown.Popover placement="bottom start" className={RADIUS}>
                  <Dropdown.Menu
                    aria-label="Работать как"
                    selectionMode="single"
                    selectedKeys={roles.filter((r) => r.title === role.title).map((r) => r.to)}
                    onAction={(key) => {
                      if (key === ADD_ROLE && addRoleHref) return onSwitchRole(addRoleHref);
                      const picked = roles.find((r) => r.to === key);
                      if (picked && picked.title !== role.title) onSwitchRole(picked.to);
                    }}
                  >
                    {[
                      ...roles.map((r) => (
                        <Dropdown.Item key={r.to} id={r.to} textValue={r.title} className={RADIUS}>
                          <Dropdown.ItemIndicator />
                          <Label>{r.title}</Label>
                        </Dropdown.Item>
                      )),
                      ...(addRoleHref ? [<AddRoleItem key={ADD_ROLE} />] : []),
                    ]}
                  </Dropdown.Menu>
                </Dropdown.Popover>
              </Dropdown>
            )}
          </div>
          {context && (
            <div className="shrink-0 rounded-3xl glass p-3 max-md:[&_[data-testid=tournament-context]]:hidden">
              {context}
            </div>
          )}
          {nav.length > 0 && (narrow ? nav.some((n) => n.label === active && n.children?.length) : true) && (
            <nav className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto rounded-3xl glass px-3 py-3 [scrollbar-width:none]" aria-label="Разделы">
              {!nav.some((n) => n.group) && (
                <p className="px-2 pb-1 text-[10px] font-semibold tracking-wider text-shell-faint uppercase max-md:hidden">Главное меню</p>
              )}
              {nav.map((item, k) => {
                const on = item.label === active;
                const heading = item.group && item.group !== nav[k - 1]?.group ? item.group : null;
                const nested = !!item.children?.length;
                const open = nested && isOpen(item.label);
                // Раскрыт — подсвечен выбранный подпункт, раздел — их шапка;
                // сложен — подсвечен сам раздел, если человек в нём.
                const lit = on && !(open && item.children!.some((c) => c.active));
                return (
                  <div key={item.label} className="contents md:flex md:flex-col md:gap-0.5">
                    {heading && (
                      <p className={'px-2 pb-1 text-[10px] font-semibold tracking-wider text-shell-faint uppercase max-md:hidden ' + (k ? 'pt-4' : '')}>
                        {heading}
                      </p>
                    )}
                    <div className="relative flex max-md:hidden">
                      <Button
                        variant="ghost"
                        aria-current={lit || undefined}
                        // Свой раздел — сложить/раскрыть; чужой — перейти (и раскрыть).
                        onPress={() => (on && nested ? toggle(item.label) : onNavigate(item.label))}
                        className={
                          'h-8 w-full justify-start gap-2 rounded-full px-3 text-[13.5px] font-medium [&_svg]:size-[15px] max-md:w-auto max-md:flex-1 max-md:justify-center ' +
                          (nested ? 'md:pr-9 ' : '') +
                          (lit ? ACTIVE : on ? 'text-shell-ink hover:bg-shell-side-hover' : IDLE)
                        }
                      >
                        {item.icon}
                        <span className="min-w-0 flex-1 truncate text-left">{item.label}</span>
                        {item.dot && !item.badge && <span aria-label="ждёт действия" className="ml-auto size-2 rounded-full bg-amber-400" data-testid="nav-dot" />}
                        {!!item.badge && (
                          <span className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-md bg-red-600 px-1 text-[10.5px] font-semibold tabular-nums text-white">
                            {item.badge}
                          </span>
                        )}
                      </Button>
                      {nested && (
                        <Button
                          isIconOnly
                          size="sm"
                          variant="ghost"
                          aria-label={(open ? 'Свернуть: ' : 'Раскрыть: ') + item.label}
                          aria-expanded={open}
                          onPress={() => toggle(item.label)}
                          className="absolute right-1 top-1/2 h-6 w-6 min-w-6 -translate-y-1/2 text-shell-muted hover:bg-shell-side-hover max-md:hidden"
                          data-testid="nav-toggle"
                        >
                          <ChevronDown size={14} className={'transition-transform ' + (open ? 'rotate-180' : '')} />
                        </Button>
                      )}
                    </div>
                    {open &&
                      item.children!.map((sub) => (
                        <Button
                          key={sub.href}
                          variant="ghost"
                          aria-current={sub.active || undefined}
                          onPress={() => onOpen?.(sub.href)}
                          className={
                            // На телефоне сайдбар — полоса: подпункты встают в неё следом.
                            // Без черты слева ✳ 16.12.2026 (просьба владельца продукта): выбранный подпункт — золотом.
                            'ml-[15px] h-7 w-[calc(100%-15px)] justify-start gap-2 border-0 pl-3.5 pr-2 text-[12.5px] font-medium max-md:ml-0 max-md:w-auto max-md:flex-1 max-md:justify-center max-md:pl-2.5 ' +
                            (sub.active ? 'text-shell-active-ink' : 'text-shell-muted hover:text-shell-ink')
                          }
                          data-testid="nav-sub"
                        >
                          <span className="min-w-0 flex-1 truncate text-left">{sub.label}</span>
                          {!!sub.badge && (
                            <span
                              className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-shell-active-ink px-1 text-[10px] font-semibold tabular-nums text-shell-bar-ink"
                              aria-label={'ждут решения: ' + sub.badge}
                              data-testid="nav-sub-badge"
                            >
                              {sub.badge}
                            </span>
                          )}
                        </Button>
                      ))}
                  </div>
                );
              })}
            </nav>
          )}

          <div className="mt-auto">
            {/* Телефон ✳ (03.11.2026, решение владельца продукта): меню человека —
                панелью снизу, а не выпадающим списком. */}
            {narrow ? (
              <>
              </>
            ) : (
            <Dropdown>
              <Dropdown.Trigger
                data-testid="side-person"
                className="flex w-full items-center gap-2.5 rounded-3xl glass px-3 py-3 text-left hover:bg-shell-side-hover"
                aria-label={person.name}
              >
                <Avatar size="sm">
                  {person.avatar && <Avatar.Image src={person.avatar} alt="" className="object-cover object-top" />}
                  <Avatar.Fallback>{person.name.slice(0, 1)}</Avatar.Fallback>
                </Avatar>
                <span className="min-w-0 flex-1 leading-tight max-md:hidden">
                  <span className="block truncate text-[12.5px] font-semibold">{person.name}</span>
                  <span className="block truncate text-[11px] text-shell-muted">{role.title}</span>
                </span>
                <ChevronsUpDown size={14} className="shrink-0 text-shell-faint max-md:hidden" />
              </Dropdown.Trigger>

              {/* Меню — HeroUI: отступы, ширина, стрелка подменю и галочка
                  выбранного — его собственные. Своё поверх одно — радиус: у HeroUI
                  он у поповера 32px, у строки 16px, у карточки человека 12px, и
                  рядом это читалось как три разные формы. Везде `RADIUS` (12px). */}
              <Dropdown.Popover placement="right bottom" className={RADIUS} data-testid="person-menu">
                <Dropdown.Menu aria-label="Профиль">
                  <Dropdown.Section>
                    <Dropdown.SubmenuTrigger>
                      <Dropdown.Item textValue={role.title} className={RADIUS} data-testid="person-role">
                        <Label>{role.title}</Label>
                        <Dropdown.SubmenuIndicator />
                      </Dropdown.Item>
                      <Dropdown.Popover className={RADIUS} data-testid="role-menu">
                        <Dropdown.Menu
                          aria-label="Работать как"
                          selectionMode="single"
                          selectedKeys={roles.filter((r) => r.title === role.title).map((r) => r.to)}
                          onAction={(key) => {
                            if (key === ADD_ROLE && addRoleHref) return onSwitchRole(addRoleHref);
                            const picked = roles.find((r) => r.to === key);
                            if (picked && picked.title !== role.title) onSwitchRole(picked.to);
                          }}
                        >
                          {[
                            ...roles.map((r) => (
                              <Dropdown.Item key={r.to} id={r.to} textValue={r.title} className={RADIUS}>
                                <Dropdown.ItemIndicator />
                                <Label>{r.title}</Label>
                              </Dropdown.Item>
                            )),
                            ...(addRoleHref ? [<AddRoleItem key={ADD_ROLE} />] : []),
                          ]}
                        </Dropdown.Menu>
                      </Dropdown.Popover>
                    </Dropdown.SubmenuTrigger>
                  </Dropdown.Section>
                  <Separator />
                  {accountMenu}
                  <Dropdown.Section>
                    <Dropdown.Item
                      textValue="Профиль"
                      className={RADIUS}
                      data-testid="person-profile"
                      onAction={openProfile}
                    >
                      <User size={16} />
                      <Label>Профиль</Label>
                    </Dropdown.Item>
                    <Dropdown.Item textValue="Выйти" variant="danger" className={RADIUS} onAction={onSignOut}>
                      <LogOut size={16} />
                      <Label>Выйти</Label>
                    </Dropdown.Item>
                  </Dropdown.Section>
                </Dropdown.Menu>
              </Dropdown.Popover>
            </Dropdown>
            )}
          </div>
        </aside>

        {/* Тело — без общей обёртки, прямо на узоре ✳ 16.12.2026 (просьба владельца продукта: «не оборачивать всё одной
            обёрткой»): части страниц стоят своими контейнерами с фоном, между ними виден узор. */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {notice}
        <main className={'group/main flex min-h-0 min-w-0 flex-1 flex-col ' + (canvas ? 'relative ' : floating || railViews || floatActions ? 'relative bg-transparent ' : 'bg-transparent ') }>
          {/* Заголовок и вкладки страницы ✳ (21.11.2026). Место заголовка
              держится и пока имя грузится — вкладки не прыгают. Пустой список
              вкладок — только заголовок с чертой (карточка члена сборной ✳
              22.11.2026: разделы открываются из профиля). */}
          {tabs && !(narrow && tabsTaken) && (
            <header
              ref={setHeaderEl}
              // На серой подложке (`canvas`) и у плавающих вкладок (`floating`) шапка — прозрачный слой поверх области:
              // содержимое прокручивается под ней, черты снизу нет ✳ (06.12.2026, 07.12.2026). Кликабельны только её кнопки.
              className={
                'group/head shrink-0 px-6 pt-5 max-md:px-4 max-md:pt-3 ' +
                (canvas || floating ? 'pointer-events-none absolute inset-x-0 top-0 z-30 pb-2 [&_button]:pointer-events-auto ' : 'relative ') +
                (tabs.length ? (inlineTabs ? 'pb-4' : '') : canvas ? '' : brandHead ? 'bg-sky-950 pb-3 text-white' : 'border-b border-shell-line pb-4')
              }
              data-testid="page-header"
            >
              {/* Без заголовка (`title` пуст, «назад» нет) — только вкладки ✳ (23.11.2026). */}
              {(heading !== undefined || back) && (
              <div className="flex min-w-0 items-center gap-2">
                {back && (
                  <Button
                    isIconOnly
                    size="sm"
                    variant="ghost"
                    aria-label={back.label}
                    className={'shrink-0 rounded-xl' + (brandHead ? ' text-white hover:bg-white/10' : '')}
                    onPress={back.onPress}
                    data-testid="page-back"
                  >
                    <ChevronLeft size={20} />
                  </Button>
                )}
                {/* Без заголовка, но с «назад» — вкладки встают в эту же строку, по центру ✳ (06.12.2026, просьба владельца продукта). */}
                {inlineTabs ? (
                  <div className="flex min-w-0 flex-1 justify-center">{tabsNav}</div>
                ) : (
                  <h1 className={'min-h-9 truncate text-[26px] leading-9 font-semibold tracking-tight max-md:text-[20px]' + (brandHead ? ' text-white' : '')} data-testid="page-title">
                    {heading}
                  </h1>
                )}
                <div ref={setCorner} className="ml-auto flex shrink-0 items-center gap-2 empty:hidden" data-testid="page-corner" />
              </div>
              )}
              {/* Без строки заголовка угол страницы («Настройки», «⋯») — справа вверху шапки, на уровне вкладок. */}
              {heading === undefined && !back && (
                <>
                  <div ref={setCornerLeft} className="absolute top-5 left-3 flex items-center gap-2 empty:hidden max-md:top-3 [&_button]:pointer-events-auto" data-testid="page-corner-left" />
                  <div ref={setCorner} className="absolute top-5 right-6 flex items-center gap-2 empty:hidden max-md:top-3 max-md:right-4 [&_button]:pointer-events-auto" data-testid="page-corner" />
                </>
              )}
              {tabs.length > 0 && !inlineTabs && (
              <div className={(heading !== undefined || back ? 'mt-3 ' : '') + 'flex flex-wrap items-center justify-center gap-x-6 gap-y-2 pb-3 ' +
                // Выбор разряда в левом углу: вкладки по центру, пока хватает места, иначе сдвигаются от него вправо.
                "group-has-[[data-testid=event-switch]]/head:flex-nowrap group-has-[[data-testid=event-switch]]/head:gap-x-0 group-has-[[data-testid=event-switch]]/head:before:min-w-48 group-has-[[data-testid=event-switch]]/head:before:flex-1 group-has-[[data-testid=event-switch]]/head:before:content-[''] group-has-[[data-testid=event-switch]]/head:after:min-w-12 group-has-[[data-testid=event-switch]]/head:after:flex-1 group-has-[[data-testid=event-switch]]/head:after:content-['']"}>
                {/* Вкладки — таблетками в светлой полосе по центру, выбранная залита акцентом ✳ (06.12.2026, образец владельца продукта). */}
                {tabsNav}
                {narrow && tabs.find((t) => t.active)?.views && (
                  <div className="mb-1.5 flex gap-1 rounded-xl bg-shell-side p-1" role="group" aria-label="Вид">
                    {tabs
                      .find((t) => t.active)!
                      .views!.map((v) => (
                        <button
                          key={v.href}
                          type="button"
                          aria-current={(v.active && !v.disabled) || undefined}
                          disabled={v.disabled}
                          onClick={() => onOpen?.(v.href)}
                          className={
                            'flex h-7 items-center gap-1.5 rounded-lg px-3 text-[12.5px] font-medium ' +
                            (v.disabled ? 'text-shell-faint opacity-50' : v.active ? 'bg-shell-active text-shell-active-ink shadow-xs' : 'text-shell-muted hover:text-shell-ink')
                          }
                          data-testid="nav-sub"
                        >
                          {v.label}
                          {!!v.badge && (
                            <span
                              className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-shell-active-ink px-1 text-[10px] font-semibold tabular-nums text-shell-bar-ink"
                              aria-label={'ждут решения: ' + v.badge}
                              data-testid="nav-sub-badge"
                            >
                              {v.badge}
                            </span>
                          )}
                        </button>
                      ))}
                  </div>
                )}
              </div>
              )}
            </header>
          )}
          {railViews && (
            <nav
              className="absolute top-1/2 left-3 z-30 flex -translate-y-1/2 flex-col gap-1 rounded-full bg-shell-page p-1 shadow-md ring-1 ring-shell-line"
              aria-label="Вид"
              data-testid="view-rail"
            >
              {railViews.map((v) => (
                <Tooltip key={v.href} delay={150} closeDelay={0}>
                  <Button
                    isIconOnly
                    variant="ghost"
                    aria-label={v.label}
                    aria-current={(v.active && !v.disabled) || undefined}
                    isDisabled={v.disabled}
                    onPress={() => onOpen?.(v.href)}
                    className={
                      'relative size-10 min-w-10 rounded-full text-[14px] font-semibold ' +
                      (v.disabled ? 'text-shell-faint opacity-50' : v.active ? 'bg-shell-pick text-shell-pick-ink shadow-sm' : 'text-shell-muted hover:bg-shell-active hover:text-shell-ink')
                    }
                    data-testid="nav-sub"
                  >
                    {v.icon ?? v.label.slice(0, 1)}
                    <span className="sr-only">{v.label}</span>
                    {!!v.badge && (
                      <span
                        className="absolute -top-0.5 -right-0.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-semibold tabular-nums text-white ring-2 ring-shell-page"
                        aria-label={'ждут решения: ' + v.badge}
                        data-testid="nav-sub-badge"
                      >
                        {v.badge}
                      </span>
                    )}
                  </Button>
                  <Tooltip.Content placement="right" offset={10}>{v.label}</Tooltip.Content>
                </Tooltip>
              ))}
            </nav>
          )}
          {/* Дети не ужимаются, лишнее уходит в прокрутку области (правило 7 в
              front/CLAUDE.md). */}
          <div
            data-scroll-root={bleed || undefined}
            className={
              'flex min-h-0 flex-1 flex-col ' +
              (bleed ? 'overflow-hidden' : 'overflow-auto px-6 [&>*]:shrink-0 ' + (tabBar ? '' : 'pb-6 ') + (floating ? '' : 'pt-5')) +
              // Панель вкладок плавает поверх содержимого ✳ (14.12.2026, просьба владельца продукта: «без подложки»):
              // запас под неё — внутри прокрутки, а не полосой под областью; у `bleed` прокручивает первый ребёнок — ему.
              (tabBar ? (bleed ? ' [&>*:first-child]:pb-[calc(96px+env(safe-area-inset-bottom))] [&:has(+[data-testid=page-footer]:not(:empty))>*:first-child]:pb-0 [&:has([data-under-footer])>*:first-child:not([data-under-footer])]:pb-0! [&_[data-under-footer]]:pb-[calc(96px+env(safe-area-inset-bottom))]' : ' pb-[calc(96px+env(safe-area-inset-bottom))] [&:has(+[data-testid=page-footer]:not(:empty))]:pb-4') : '') +
              // Экран, который прокручивается целиком (`data-under-footer`) ✳ (31.12.2026): кнопки внизу плавают над ним, запас под них — в его прокрутке.
              ' [&:has(+[data-testid=page-footer]:not(:empty))_[data-under-footer]]:pb-20! max-md:[&:has(+[data-testid=page-footer]:not(:empty))_[data-under-footer]]:pb-[calc(170px+env(safe-area-inset-bottom))]!' +
              // Колонке видов — место слева, чтобы она не закрывала начало строк.
              (railViews ? ' pl-16' : '') +
              // Плавающей полосе действий — запас внизу прокрутки, чтобы последняя строка выходила из-под неё.
              (floatActions && actions ? (bleed ? ' [&>*:first-child]:pb-28' : ' pb-28') : '') +
              // У плавающих вкладок отступ под шапку — внутри прокрутки: у `bleed` прокручивает первый ребёнок, отступ — ему.
              // Экран с колонками ставит `data-page-top` и берёт `--page-top` сам — в каждой колонке, чтобы черты шли до верха.
              (floating && bleed ? ' [&>*:first-child:not([data-page-top])]:pt-[var(--page-top)]' : '')
            }
            style={floating ? (bleed ? ({ '--page-top': headerH + 'px' } as CSSProperties) : { paddingTop: headerH + 20 }) : undefined}
          >
            {title && !tabs && <h1 className="pb-4 text-xl font-semibold tracking-tight">{title}</h1>}
            {narrow && accountPage ? (
              <AccountPage
                more={more}
                active={active}
                onNavigate={(label) => {
                  setAccountPage(false);
                  onNavigate(label);
                }}
                person={person}
                role={role}
                roles={roles}
                onSwitchRole={onSwitchRole}
                addRoleHref={addRoleHref}
                onProfile={openProfile}
                onSignOut={onSignOut}
                extra={account}
                banner={accountBanner}
                avatarEdit={accountAvatar}
                links={accountLinks}
              />
            ) : (
              <>
            {narrow && !tabs?.length && phoneViews && phoneViews.length > 0 && (
              // Телефон: виды раздела («Месяц · Таблица») — переключателем над содержимым; длинный прокручивается. У страницы
              // со своими вкладками — только они. Запас под нижнюю панель — у содержимого, а не у полосы.
              <div className="flex shrink-0 overflow-x-auto px-4 pt-3 !pb-1 [scrollbar-width:none] [&+*]:pb-[calc(96px+env(safe-area-inset-bottom))]">
                <div className="mx-auto flex w-max shrink-0 gap-1 rounded-full bg-shell-side p-1 ring-1 ring-shell-line" role="group" aria-label="Виды">
                  {phoneViews.map((sub) => (
                    <button
                      key={sub.href}
                      type="button"
                      aria-current={sub.active || undefined}
                      onClick={() => onOpen?.(sub.href)}
                      className={'flex items-center gap-1.5 rounded-full px-4 py-1.5 text-[13px] font-medium ' + (sub.active ? 'bg-shell-page text-shell-ink shadow-sm' : 'text-shell-muted')}
                      data-testid="nav-sub"
                    >
                      {sub.label}
                      {!!sub.badge && (
                        <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-semibold tabular-nums text-white" data-testid="nav-sub-badge">
                          {sub.badge}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {children}
              </>
            )}
          </div>
          {/* Полоса действий внизу: кнопки кабинета (`actions`) и экрана (`PageFooter`, порталом) ✳ (01.12.2026). */}
          {/* `floatActions` ✳ (17.12.2026, просьба владельца продукта: «кнопка — плавающей»): та же полоса, но слоем поверх
              содержимого — справа внизу стеклянной плашкой; на телефоне — во всю ширину с отступами. */}
          {/* На телефоне полоса стоит над панелью вкладок ✳ (27.12.2026): панель плавает поверх и закрывала кнопки. */}
          <div
            ref={setFooter}
            className={
              (floatActions
                ? 'pointer-events-none absolute inset-x-0 bottom-0 z-20 flex justify-end px-6 empty:hidden max-md:px-4 ' + (tabBar ? '' : 'pb-[calc(20px+env(safe-area-inset-bottom))]')
                : 'flex shrink-0 items-center justify-end gap-2 px-6 pt-3 empty:hidden max-md:px-4 group-has-[[data-under-footer]]/main:pointer-events-none group-has-[[data-under-footer]]/main:absolute group-has-[[data-under-footer]]/main:inset-x-0 group-has-[[data-under-footer]]/main:bottom-0 group-has-[[data-under-footer]]/main:z-20 [&>*]:pointer-events-auto ' + (tabBar ? '' : 'pb-3')) +
              (tabBar ? 'pb-[calc(88px+env(safe-area-inset-bottom))]' : '')
            }
            data-testid="page-footer"
          >
            {floatActions && actions ? (
              <div className="pointer-events-auto flex max-w-full items-center gap-3 rounded-3xl glass px-4 py-3 empty:hidden max-md:w-full" data-testid="page-actions-float">
                {actions}
              </div>
            ) : (
              actions
            )}
          </div>
        </main>
        </div>
      </div>

      {/* Телефон: разделы кабинета — панелью вкладок внизу ✳ (23.11.2026, решение
          владельца продукта). Значок над подписью, выбранный — цветом акцента;
          виды раздела («Месяц · Таблица») остаются полосой сверху. Экран без
          шапки (`phoneBare`, табло судьи) — без панели. */}
      {tabBar && (
        <nav
          aria-label="Разделы"
          className="absolute inset-x-3 bottom-[calc(12px+env(safe-area-inset-bottom))] z-40 flex gap-0.5 rounded-[28px] bg-[color-mix(in_srgb,var(--card)_88%,transparent)] p-1.5 shadow-[0_10px_30px_color-mix(in_srgb,var(--color-brand-900)_18%,transparent)] ring-1 ring-shell-line backdrop-blur-xl"
          data-testid="tab-bar"
        >
          {tabs3.map((item) => {
            const on = item.label === active && !accountPage;
            return (
              <button
                key={item.label}
                type="button"
                aria-current={on || undefined}
                onClick={() => {
                  setAccountPage(false);
                  onNavigate(item.label);
                }}
                className={
                  // Выбранная — цветом акцента и чертой над значком, без подложки ✳ (14.12.2026, просьба владельца продукта).
                  'relative flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 py-1.5 text-[10.5px] [&_svg]:size-[22px] ' +
                  (on ? 'font-semibold text-brand-600' : 'font-medium text-shell-muted')
                }
                data-testid="tab-bar-item"
              >
                {on && <span aria-hidden className="absolute -top-1 left-1/2 h-[3px] w-6 -translate-x-1/2 rounded-full bg-brand-500" />}
                {item.icon}
                <span className="max-w-full truncate">{item.short ?? item.label}</span>
                {!!item.badge && (
                  <span className="absolute top-0.5 left-[calc(50%+6px)] inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-semibold tabular-nums text-white">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
          {/* «Меню» — последняя вкладка: остальные разделы и человек (роль, профиль, «Выйти»). */}
          <button
            type="button"
            onClick={() => (onOpenMenu ? onOpenMenu() : setAccountPage(true))}
            aria-label="Профиль"
            aria-current={menuLit || undefined}
            className={'relative flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 py-1.5 text-[10.5px] ' + (menuLit ? 'font-semibold text-brand-600' : 'font-medium text-shell-muted')}
            data-testid="side-person"
          >
            {menuLit && <span aria-hidden className="absolute -top-1 left-1/2 h-[3px] w-6 -translate-x-1/2 rounded-full bg-brand-500" />}
            {/* Вкладка «Профиль» — своё фото размером значка соседних вкладок ✳ (13.12.2026, просьбы владельца продукта:
                «фото вместо значка», «не Меню, а Профиль», «размером как кнопки»); выбрана — кольцо акцента. */}
            <Avatar className={'size-[22px] ' + (menuLit ? 'ring-2 ring-brand-500' : 'ring-1 ring-shell-line')} data-testid="tab-avatar">
              {person.avatar && <Avatar.Image src={person.avatar} alt="" className="object-cover object-top" />}
              <Avatar.Fallback className="text-[10px]">{person.name.slice(0, 1)}</Avatar.Fallback>
            </Avatar>
            <span className="max-w-full truncate">{t('tab_profile')}</span>
          </button>
        </nav>
      )}

      {/* Профиль — окно поверх экрана, а не страница: у каждой роли своя
          оболочка, а профиль один на человека. */}
      {/* Без `Modal`-обёртки: она — триггер (DialogTrigger) и ждёт кнопку
          внутри, а профиль открывается пунктом меню. Окно ведёт состояние. */}
      <ModalSheet isOpen={profile.isOpen} onOpenChange={profile.setOpen} size="sm" className={RADIUS} testId="profile">
            <Modal.Header className="flex flex-col items-center gap-3 pt-2 text-center">
              <Avatar size="lg">
                {person.avatar && <Avatar.Image src={person.avatar} alt="" className="object-cover object-top" />}
                <Avatar.Fallback>{person.name.slice(0, 1)}</Avatar.Fallback>
              </Avatar>
              <Modal.Heading className="text-lg font-semibold">{person.name}</Modal.Heading>
              {person.email && <p className="text-[13px] text-shell-muted">{person.email}</p>}
            </Modal.Header>
            <Modal.Body className="flex flex-wrap justify-center gap-2 pb-2">
              {roles.map((r) => (
                <Chip key={r.to} size="sm" variant="soft" color={r.title === role.title ? 'accent' : 'default'}>
                  {r.title}
                </Chip>
              ))}
            </Modal.Body>
          </ModalSheet>
    </div>
    </PageFooterSlot>
    </PageCornerLeftContext.Provider>
    </PageCornerContext.Provider>
    </PageTabsContext.Provider>
  );
}

/** Страница «Меню» на телефоне ✳ (23.11.2026, решения владельца продукта):
    кто вошёл, разделы, не поместившиеся в панель вкладок, «Работать как»
    (роли), «Профиль» и «Выйти» — строками меню. Голова ✳ (13.12.2026, образец владельца продукта; заголовка «Меню» нет — просьба владельца продукта): аватар по центру на нижнем крае баннера, под ним имя и почта, ниже цифры роли
    (`extra`, отдельным рядом: у спортсмена — рейтинг, матчи, победы); метки роли нет, обёрток-карточек нет, разделители
    строк — во всю ширину (13.12.2026). */
const ROW = 'flex w-full items-center gap-3 px-4 py-3.5 text-left text-[15px]';
/* Группа строк «Меню» ✳ 31.12.2026 (просьба владельца продукта: «на телефоне не оборачивать, а разделять чертой»): строки от края до края,
   черта видна и на песочном; подпись над группой серая — одинаково у всех. */
export const GROUP = 'divide-y divide-sky-950/12 border-y border-sky-950/12';
const GROUP_TITLE = 'px-4 pb-2 text-[12px] font-semibold tracking-wider text-shell-muted uppercase';

/** Строки-ссылки на «Меню» тем же видом, что «Разделы»: значок, подпись, стрелка, разделители во всю ширину ✳ (13.12.2026). */
export function AccountLinks({ title, items }: { title?: string; items: { label: string; href: string; icon: ReactNode; /** Строка раскрывает следующий список на месте, а не ведёт на страницу. */ onPress?: () => void }[] }) {
  if (!items.length) return null;
  return (
    // Каждая группа — своим контейнером над узором ✳ 16.12.2026 (просьба владельца продукта).
    <section>
      {title && <p className={GROUP_TITLE}>{title}</p>}
      <div className={GROUP}>
        {items.map((item) => {
          const row = (
            <>
              <span className="text-shell-muted [&_svg]:size-[18px]">{item.icon}</span>
              <span className="min-w-0 flex-1 truncate">{item.label}</span>
              <ChevronRight size={18} className="text-shell-faint" />
            </>
          );
          return item.onPress ? (
            <button key={item.href} type="button" onClick={item.onPress} className={ROW} data-testid="account-link">{row}</button>
          ) : (
            <Link key={item.href} href={item.href} className={ROW} data-testid="account-link">{row}</Link>
          );
        })}
      </div>
    </section>
  );
}

/** Ключ пункта «Добавить роль» в меню «Работать как». */
const ADD_ROLE = '__add-role';

/** «+ Добавить роль» — последней строкой меню ролей; ведёт на регистрацию недостающей роли. */
function AddRoleItem() {
  return (
    <Dropdown.Item id={ADD_ROLE} textValue="Добавить роль" className={RADIUS} data-testid="add-role">
      <Plus size={16} className="text-(--accent)" />
      <Label>Добавить роль</Label>
    </Dropdown.Item>
  );
}

function AccountPage({ more, active, onNavigate, person, roles, role, onSwitchRole, addRoleHref, onProfile, onSignOut, extra, banner, avatarEdit, links }: {
  more: ShellNavItem[];
  active?: string;
  onNavigate: (label: string) => void;
  person: { name: string; email?: string | null; avatar?: string | null };
  role: { title: string };
  roles: ShellRole[];
  onSwitchRole: (to: string) => void;
  addRoleHref?: string;
  onProfile: () => void;
  onSignOut: () => void;
  extra?: ReactNode;
  banner?: ReactNode;
  avatarEdit?: ReactNode;
  links?: ReactNode;
}) {
  const { t } = useTranslation();
  const row = ROW;
  return (
    // Баннер — во всю ширину; группы строк — с чертой, без карточек (`GROUP`) ✳ 31.12.2026.
    // Прокручивает сама ✳ (13.12.2026): у `bleed` рамка не прокручивается, прокрутка — у первого ребёнка; запас снизу — под панель вкладок.
    <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto pb-28 [&>*]:shrink-0" data-testid="account-page">
      <div data-testid="account-card">
        {banner ? (
          <div className="relative h-80 overflow-hidden" data-testid="account-banner">
            {banner}
          </div>
        ) : (
          <div className="h-16" />
        )}
        <div className="relative flex flex-col items-center px-4 pt-16 text-center">
          <Avatar className="absolute -top-14 left-1/2 z-10 size-28 -translate-x-1/2 rounded-full ring-4 ring-brand-500">
            {person.avatar && <Avatar.Image src={person.avatar} alt="" className="object-cover object-top" />}
            <Avatar.Fallback className="rounded-full text-[36px]">{person.name.slice(0, 1)}</Avatar.Fallback>
          </Avatar>
          {avatarEdit && <span className="absolute top-7 left-[calc(50%+26px)] z-20">{avatarEdit}</span>}
          <div className="max-w-full truncate text-[20px] leading-tight font-semibold">{person.name}</div>
          {person.email && <div className="mt-0.5 max-w-full truncate text-[13px] text-shell-muted">{person.email}</div>}
        </div>
        {/* Цифры — отдельно под именем ✳ (13.12.2026, просьба владельца продукта). */}
        {extra && <div className="mt-4 px-4">{extra}</div>}
      </div>
      {links}
      {/* Свои строки кабинета (`links`) — всё меню кабинета ✳ (13.12.2026, просьба владельца продукта: «разложить по разделам»):
          тогда ни «Разделов», ни строки «Профиль» — кабинет сам раскладывает их по группам. */}
      {!links && more.length > 0 && (
        <section>
          <p className={GROUP_TITLE}>Разделы</p>
          <div className={GROUP}>
            {more.map((item) => {
              const on = item.label === active;
              return (
                <button
                  key={item.label}
                  type="button"
                  className={row + ' [&>svg:first-child]:size-[18px] ' + (on ? 'text-brand-700' : '')}
                  onClick={() => onNavigate(item.label)}
                  aria-current={on || undefined}
                  data-testid="menu-nav-item"
                >
                  <span className="text-shell-muted [&_svg]:size-[18px]">{item.icon}</span>
                  <span className="min-w-0 flex-1 truncate">{item.label}</span>
                  {!!item.badge && (
                    <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[11px] font-semibold tabular-nums text-white">{item.badge}</span>
                  )}
                  <ChevronRight size={18} className="text-shell-faint" />
                </button>
              );
            })}
          </div>
        </section>
      )}
      {(roles.length > 1 || addRoleHref) && (
        <section>
          <p className={GROUP_TITLE}>Работать как</p>
          <div className={GROUP}>
            {roles.map((r) => {
              const on = r.title === role.title;
              return (
                <button key={r.to} type="button" className={row} onClick={() => !on && onSwitchRole(r.to)} aria-current={on || undefined}>
                  <span className="min-w-0 flex-1 truncate">{r.title}</span>
                  {on && <Check size={18} className="text-brand-600" />}
                </button>
              );
            })}
            {addRoleHref && (
              <button type="button" className={row} onClick={() => onSwitchRole(addRoleHref)} data-testid="add-role">
                <Plus size={18} className="text-(--accent)" />
                <span className="min-w-0 flex-1 truncate">Добавить роль</span>
              </button>
            )}
          </div>
        </section>
      )}
      <div className={GROUP}>
        {!links && (
          <button type="button" className={row} onClick={onProfile} data-testid="person-profile">
            <User size={18} className="text-shell-muted" />
            <span className="flex-1">Профиль</span>
            <ChevronRight size={18} className="text-shell-faint" />
          </button>
        )}
        <button type="button" className={row + ' text-red-600'} onClick={onSignOut} data-testid="person-signout">
          <LogOut size={18} />
          <span className="flex-1">{t('sign_out')}</span>
        </button>
      </div>
    </div>
  );
}
