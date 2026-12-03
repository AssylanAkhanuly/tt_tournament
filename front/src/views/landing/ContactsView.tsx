'use client';

/* Контакты на сайте ✳ (03.12.2026, «ТЗ новый сайт» — «Контакты»: адрес, телефон, email, карта, форма обратной
   связи; на главной — «Контактная информация»; SITE.md). Данные — настройки сайта (`server/site/settings.ts`), их
   правит администратор федерации; чего в настройках нет, той строки нет и здесь. Карта — только когда задана
   точка. */

import { ArrowUpRight, Mail, MapPin, Phone, Send } from 'lucide-react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { FeedbackForm } from '@/features/site-feedback/FeedbackForm';
import type { SiteSettings } from '@/server/site/settings';

import { SectionHead } from './SectionHead';
import { DISPLAY, SiteBand, SiteFrame } from './SiteFrame';

const ContactMap = dynamic(() => import('./ContactMapLeaflet'), { ssr: false, loading: () => <div className="h-full w-full bg-neutral-100" /> });

const SOCIAL_LABEL: Record<keyof SiteSettings['social'], string> = { facebook: 'Facebook', instagram: 'Instagram', youtube: 'YouTube', telegram: 'Telegram', tiktok: 'TikTok' };

const tel = (p: string) => 'tel:' + p.replace(/[^\d+]/g, '');

const hasContacts = (s: SiteSettings) => !!(s.contacts.address || s.contacts.phones.length || s.contacts.email);

function Item({ icon, label, children, testId }: { icon: ReactNode; label: string; children: ReactNode; testId: string }) {
  return (
    <div className="flex gap-4" data-testid={testId}>
      <span className="flex size-11 shrink-0 items-center justify-center bg-brand-50 text-brand-500" aria-hidden>
        {icon}
      </span>
      <div className="flex min-w-0 flex-col gap-1">
        <span className="text-xs font-semibold tracking-widest text-neutral-500 uppercase">{label}</span>
        <div className="flex min-w-0 flex-col gap-0.5 text-base break-words text-neutral-900">{children}</div>
      </div>
    </div>
  );
}

function Social({ social }: { social: SiteSettings['social'] }) {
  const keys = (Object.keys(SOCIAL_LABEL) as (keyof typeof SOCIAL_LABEL)[]).filter((k) => social[k]);
  if (!keys.length) return null;
  return (
    <ul className="m-0 flex list-none flex-wrap gap-2 p-0" data-testid="contacts-social">
      {keys.map((k) => (
        <li key={k}>
          <a href={social[k]} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 border border-neutral-200 px-3 py-1.5 text-sm font-semibold text-brand-600 hover:border-brand-400" data-testid={`contacts-social-${k}`}>
            {SOCIAL_LABEL[k]} <ArrowUpRight className="size-3.5" aria-hidden />
          </a>
        </li>
      ))}
    </ul>
  );
}

/** Адрес, телефоны, почта — столбцом (страница) или в ряд (главная). */
function ContactItems({ contacts, row }: { contacts: SiteSettings['contacts']; row?: boolean }) {
  return (
    <div className={row ? 'grid gap-6 sm:grid-cols-2 lg:grid-cols-3' : 'flex flex-col gap-6'}>
      {contacts.address && (
        <Item icon={<MapPin className="size-5" />} label="Адрес" testId="contacts-address">
          <span>{contacts.address}</span>
        </Item>
      )}
      {contacts.phones.length > 0 && (
        <Item icon={<Phone className="size-5" />} label="Телефон" testId="contacts-phones">
          {contacts.phones.map((p) => (
            <a key={p} href={tel(p)} className="hover:text-brand-600">
              {p}
            </a>
          ))}
        </Item>
      )}
      {contacts.email && (
        <Item icon={<Mail className="size-5" />} label="E-mail" testId="contacts-email">
          <a href={'mailto:' + contacts.email} className="hover:text-brand-600">
            {contacts.email}
          </a>
        </Item>
      )}
    </div>
  );
}

/** Страница `/contacts`. */
export function ContactsView({ settings }: { settings: SiteSettings }) {
  const { contacts, social } = settings;
  const point = contacts.lat !== null && contacts.lng !== null ? { lat: contacts.lat, lng: contacts.lng } : null;
  return (
    <SiteFrame testId="site-contacts">
      <SiteBand title="Контакты" />
      <div className="mx-auto grid max-w-7xl gap-12 px-4 py-12 md:px-8 md:py-16 lg:grid-cols-[1fr_1.2fr]">
        <div className="flex min-w-0 flex-col gap-8">
          {hasContacts(settings) ? <ContactItems contacts={contacts} /> : <p className="m-0 text-neutral-500" data-testid="contacts-empty">Контакты не указаны</p>}
          <Social social={social} />
          {point && (
            <div className="h-72 border border-neutral-200 md:h-80">
              <ContactMap lat={point.lat} lng={point.lng} label={contacts.address || 'ФНТ РК'} />
            </div>
          )}
        </div>
        <section id="feedback" className="flex min-w-0 scroll-mt-20 flex-col gap-6 border border-neutral-200 p-5 md:p-8" aria-labelledby="feedback-title">
          <h2 id="feedback-title" className={`${DISPLAY} m-0 text-2xl font-bold text-brand-600 md:text-3xl`}>
            Обратная связь
          </h2>
          <FeedbackForm />
        </section>
      </div>
    </SiteFrame>
  );
}

/** Блок «Контакты» на главной: адрес, телефоны, почта, соцсети и переход к форме. Нет контактов — блока нет. */
export function LandingContacts({ settings }: { settings: SiteSettings }) {
  if (!hasContacts(settings)) return null;
  return (
    <section id="contacts" className="scroll-mt-16 border-t border-neutral-200 bg-white" data-testid="site-contacts-block">
      <div className="mx-auto flex max-w-7xl flex-col gap-8 px-4 py-12 md:px-8 md:py-16">
        <SectionHead title="Контакты" href="/contacts" link="Все контакты" testId="contacts-all" />
        <ContactItems contacts={settings.contacts} row />
        <div className="flex flex-wrap items-center gap-4">
          <Social social={settings.social} />
          <Link href="/contacts#feedback" className="ml-auto inline-flex items-center gap-2 rounded-lg bg-brand-600 px-5 py-3 text-sm font-semibold text-white hover:bg-brand-500" data-testid="contacts-write">
            <Send className="size-4" aria-hidden /> Написать нам
          </Link>
        </div>
      </div>
    </section>
  );
}
