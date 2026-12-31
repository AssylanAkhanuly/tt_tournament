'use client';

/* Контакты на сайте ✳ (03.12.2026, «ТЗ новый сайт» — «Контакты»: адрес, телефон, email, карта, форма обратной связи;
   SITE.md). Данные — настройки сайта (`server/site/settings.ts`), их правит администратор федерации; чего в настройках нет,
   того нет и здесь. Карта — только когда задана точка. ✳ 20.12.2026 — новый вид сайта: слева сведения карточкой цвета
   палитры, справа форма, ниже карта во всю ширину. */

import dynamic from 'next/dynamic';
import type { ReactNode } from 'react';

import { FeedbackForm } from '@/features/site-feedback/FeedbackForm';
import type { SiteSettings } from '@/server/site/settings';
import { T } from '@/shared/i18n/Site';

import { INNER } from './court/courtStyles';
import { CARD, FACE } from './landingStyles';
import { PageHero } from './PageHero';
import { HEADING, SiteFrame } from './SiteFrame';
import { SOCIAL_LABEL, SocialIcon, socialsOf } from './social';

const ContactMap = dynamic(() => import('./ContactMapLeaflet'), { ssr: false, loading: () => <div className="size-full bg-sky-950/10" /> });

const tel = (p: string) => 'tel:' + p.replace(/[^\d+]/g, '');
const VALUE = `${FACE} text-[1.375rem] leading-[1.25] break-words md:text-[1.625rem]`;
const LINKED = 'w-fit decoration-1 underline-offset-4 outline-offset-4 outline-current hover:underline focus-visible:outline-2';

function Row({ label, children, testId }: { label: string; children: ReactNode; testId: string }) {
  return (
    <div className="flex flex-col gap-1.5 border-t border-current/25 py-5 first:border-t-0 first:pt-0" data-testid={testId}>
      <span className="text-[0.9375rem] opacity-85"><T>{label}</T></span>
      <div className={`flex flex-col ${VALUE}`}>{children}</div>
    </div>
  );
}

/** Страница `/contacts`. */
export function ContactsView({ settings }: { settings: SiteSettings }) {
  const { contacts, social } = settings;
  const point = contacts.lat !== null && contacts.lng !== null ? { lat: contacts.lat, lng: contacts.lng } : null;
  const hasAny = !!(contacts.address || contacts.phones.length || contacts.email);
  const keys = socialsOf(social);
  return (
    <SiteFrame testId="site-contacts">
      <PageHero title="Контакты" />
      <div className={`${INNER} flex flex-col gap-4 pt-8 md:pt-12`}>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
          <section className="flex flex-col justify-between gap-8 rounded-[1.75rem] bg-(--pv-accent) p-6 text-(--pv-on) md:p-9" aria-label="Как связаться">
            {hasAny ? (
              <div>
                {contacts.phones.length > 0 && <Row label="Телефон" testId="contacts-phones">{contacts.phones.map((p) => <a key={p} href={tel(p)} className={LINKED}>{p}</a>)}</Row>}
                {contacts.email && <Row label="E-mail" testId="contacts-email"><a href={'mailto:' + contacts.email} className={LINKED}>{contacts.email}</a></Row>}
                {contacts.address && <Row label="Адрес" testId="contacts-address"><span>{contacts.address}</span></Row>}
              </div>
            ) : (
              <p className="m-0" data-testid="contacts-empty"><T>Контакты не указаны</T></p>
            )}
            {keys.length > 0 && (
              <ul className="m-0 -ml-2.5 flex list-none flex-wrap p-0" data-testid="contacts-social">
                {keys.map((k) => (
                  <li key={k}>
                    <a href={social[k]} target="_blank" rel="noopener noreferrer" aria-label={SOCIAL_LABEL[k]} title={SOCIAL_LABEL[k]} className="flex size-12 items-center justify-center rounded-full outline-current transition-opacity hover:opacity-70 focus-visible:outline-2" data-testid={`contacts-social-${k}`}><SocialIcon name={k} className="size-8" /></a>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section id="feedback" className={`${CARD} flex min-w-0 scroll-mt-28 flex-col gap-6 p-6 md:p-9`} aria-labelledby="feedback-title">
            <h2 id="feedback-title" className={`${HEADING} m-0`}><T>Написать нам</T></h2>
            <FeedbackForm />
          </section>
        </div>
        {point && (
          // `isolate` — слои Leaflet (z-index 400+) иначе встают поверх закреплённой шапки сайта.
          <section className="relative isolate h-96 overflow-hidden rounded-[1.75rem] md:h-[32rem]" aria-label="На карте">
            <ContactMap lat={point.lat} lng={point.lng} label={contacts.address || 'ФНТ РК'} />
            {/* Условия OpenStreetMap требуют назвать источник рядом с картой. */}
            <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer" className="absolute right-3 bottom-3 z-[500] rounded-full bg-white px-3 py-1.5 text-[0.75rem] text-sky-950" data-testid="contacts-map-source">© OpenStreetMap</a>
          </section>
        )}
      </div>
    </SiteFrame>
  );
}
