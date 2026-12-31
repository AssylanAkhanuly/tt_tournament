'use client';

/* Меню сайта на телефоне ✳ 31.12.2026 (просьба владельца продукта: «как на других сайтах»; образцы — World Aquatics и LTA): во весь экран,
   сверху знак и крестик на тех же местах, что в шапке; разделы крупными строками через черту, подпункты раскрываются под своим разделом
   (раздел открытой страницы раскрыт сразу), внизу — «Войти». */

import { Accordion, Button, Modal } from '@heroui/react';
import Link from 'next/link';
import { useState } from 'react';

import { QttLogoAnimated } from '../QttLogoAnimated';
import { IconClose, IconMenu, IconUser } from './courtIcons';
import { LangRow } from './LangSwitch';
import { currentLink, MENUS, NAV } from './nav';
import { T, useSiteText } from '@/shared/i18n/Site';

const ICON = 'flex size-10 min-w-10 items-center justify-center rounded-[0.75rem] bg-transparent p-0 text-sky-950';

export function PhoneMenu({ bare }: { bare: boolean }) {
  const tr = useSiteText();
  const [at, setAt] = useState<string | null>(null);
  const close = () => setAt(null);
  const section = at === null ? undefined : NAV.find(([href]) => currentLink((MENUS[href] ?? []).map(([h]) => h), at))?.[0];
  return (
    <>
      <Button isIconOnly variant="ghost" aria-label={tr('Разделы')} className={ICON + ' lg:hidden'} onPress={() => setAt(window.location.pathname + window.location.search)} data-testid="site-menu">
        <IconMenu />
      </Button>
      <Modal.Backdrop variant="transparent" isOpen={at !== null} onOpenChange={(open) => !open && close()}>
        <Modal.Container size="full">
          <Modal.Dialog aria-label="Разделы сайта" className="flex flex-col bg-white p-0 text-sky-950" data-testid="site-menu-dialog">
            <div className={'relative flex shrink-0 items-center px-2 md:px-6 ' + (bare ? 'h-20 justify-center md:h-14 md:justify-start' : 'h-14')}>
              <Link href="/" aria-label="На главную" onClick={close} className="rounded-[0.75rem] px-3 py-1">
                <QttLogoAnimated light className={'block w-auto ' + (bare ? 'h-11 md:h-8' : 'h-8')} />
              </Link>
              <Button isIconOnly variant="ghost" aria-label={tr('Закрыть')} className={ICON + ' absolute top-1/2 right-2 -translate-y-1/2 md:right-6'} onPress={close} data-testid="site-menu-close">
                <IconClose />
              </Button>
            </div>
            <nav aria-label="Разделы сайта" className="min-h-0 flex-1 overflow-y-auto border-t border-sky-950/10">
              <Accordion key={at} defaultExpandedKeys={section ? [section] : []} className="[contain:none]">
                {NAV.map(([href, label]) => {
                  const items = MENUS[href];
                  // Раздел без подпунктов — сразу ссылкой, такой же строкой.
                  if (!items) return (
                    <Link key={href} href={href} onClick={close} aria-current={at?.split('?')[0] === href ? 'page' : undefined} className="block border-b border-(--separator,var(--border)) px-5 py-5 text-[1.375rem] leading-tight font-medium tracking-[-0.02em] aria-[current=page]:text-qtt-teal" data-testid="site-menu-link"><T>{label}</T></Link>
                  );
                  const now = at === null ? undefined : currentLink(items.map(([h]) => h), at);
                  return (
                    <Accordion.Item key={href} id={href}>
                      <Accordion.Heading>
                        <Accordion.Trigger className="px-5 py-5 text-[1.375rem] leading-tight font-medium tracking-[-0.02em]" data-testid="site-menu-section" data-section={label}>
                          <T>{label}</T>
                          <Accordion.Indicator className="size-5 text-sky-950" />
                        </Accordion.Trigger>
                      </Accordion.Heading>
                      <Accordion.Panel>
                        <Accordion.Body className="flex flex-col px-5 pt-0 pb-4">
                          {items.map(([to, name]) => (
                            <Link key={to} href={to} onClick={close} aria-current={to === now ? 'page' : undefined} className="py-3 text-[1.0625rem] leading-snug text-neutral-600 aria-[current=page]:font-semibold aria-[current=page]:text-qtt-teal">
                              <T>{name}</T>
                            </Link>
                          ))}
                        </Accordion.Body>
                      </Accordion.Panel>
                    </Accordion.Item>
                  );
                })}
              </Accordion>
            </nav>
            <div className="shrink-0 px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
              <LangRow />
              <Link href="/login" onClick={close} className="flex h-12 items-center justify-center gap-2 rounded-full bg-sky-950 text-[1rem] font-medium text-white" data-testid="site-menu-login">
                <IconUser className="size-4.5" /> <T>Войти</T>
              </Link>
            </div>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </>
  );
}
