'use client';

/* Контакты на сайте ✳ (03.12.2026, «ТЗ новый сайт» — «Контакты»: адрес, телефон, email, карта, форма обратной
   связи; SITE.md). С 12.12.2026 — по образцу владельца продукта («Contact Us», Luna UI,
   pinterest.com/pin/928163804466858784): форма на светлой панели и рядом высокий снимок, ниже контакты столбцами
   по центру со значком в круге, под ними — светлая панель с адресом и картой. Снимок — зал чемпионата РК 2026 в
   Алматы из галереи федерации (`public/site/contacts.webp`).

   Данные — настройки сайта (`server/site/settings.ts`), их правит администратор федерации; чего в настройках нет,
   того нет и здесь. Карта — только когда задана точка.

   ✳ 16.12.2026 (рамка и вид — по образцу toulousefc.com, как календарь): тёмная страница, огромный узкий заголовок,
   контакты — белым по тёмному со значками в золотых кругах, панель карты и соцсетей — полупрозрачная. Форма обратной
   связи — общая (`features/site-feedback`), у неё светлые поля: она стоит белой карточкой со скруглением образца. */

import { Mail, MapPin, Phone } from 'lucide-react';
import dynamic from 'next/dynamic';
import type { ReactNode } from 'react';

import { FeedbackForm } from '@/features/site-feedback/FeedbackForm';
import type { SiteSettings } from '@/server/site/settings';

import { CONDENSED } from './landingStyles';
import { PageHero } from './PageHero';
import { CONTAINER } from './shot';
import { SiteFrame } from './SiteFrame';
import { SOCIAL_LABEL, SocialIcon, socialsOf } from './social';

const ContactMap = dynamic(() => import('./ContactMapLeaflet'), { ssr: false, loading: () => <div className="h-full w-full bg-white/10" /> });

const tel = (p: string) => 'tel:' + p.replace(/[^\d+]/g, '');

function Column({ icon, label, children, testId }: { icon: ReactNode; label: string; children: ReactNode; testId: string }) {
  return (
    <div className="flex min-w-0 flex-1 basis-64 flex-col items-center gap-1.5 text-center" data-testid={testId}>
      <span className="mb-3 flex size-14 items-center justify-center rounded-full bg-yellow-400 text-sky-950" aria-hidden>
        {icon}
      </span>
      <span className={`${CONDENSED} mb-1 text-2xl text-white`}>{label}</span>
      <div className="flex max-w-xs min-w-0 flex-col gap-1 text-[15px] break-words text-white/70">{children}</div>
    </div>
  );
}

function Social({ social }: { social: SiteSettings['social'] }) {
  const keys = socialsOf(social);
  if (!keys.length) return null;
  return (
    <ul className="m-0 flex list-none flex-wrap gap-3 p-0" data-testid="contacts-social">
      {keys.map((k) => (
        <li key={k}>
          <a
            href={social[k]}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={SOCIAL_LABEL[k]}
            title={SOCIAL_LABEL[k]}
            className="flex size-14 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-yellow-400 hover:text-sky-950"
            data-testid={`contacts-social-${k}`}
          >
            <SocialIcon name={k} className="size-6" />
          </a>
        </li>
      ))}
    </ul>
  );
}

/** Страница `/contacts`. */
export function ContactsView({ settings }: { settings: SiteSettings }) {
  const { contacts, social } = settings;
  const point = contacts.lat !== null && contacts.lng !== null ? { lat: contacts.lat, lng: contacts.lng } : null;
  const hasAny = !!(contacts.address || contacts.phones.length || contacts.email);
  const hasSocial = socialsOf(social).length > 0;
  return (
    <SiteFrame testId="site-contacts" dark>
      <PageHero title="Контакты" dark />
      <div className={`${CONTAINER} flex flex-col gap-14 pb-14 md:gap-20 md:pb-20`}>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,2.1fr)_minmax(0,1fr)]">
          {/* Форма — в тёмной теме платформы поддеревом (`data-theme-scope`) ✳ 16.12.2026: поля общие с кабинетами. */}
          <section id="feedback" data-theme-scope="dark" className="flex min-w-0 scroll-mt-24 flex-col rounded-[28px] bg-white/[0.06] p-5 text-neutral-900 ring-1 ring-white/10 md:p-8" aria-label="Обратная связь">
            <FeedbackForm />
          </section>
          <div className="relative overflow-hidden rounded-[28px] bg-white/10 max-lg:aspect-[16/11] lg:min-h-[34rem]">
            {/* eslint-disable-next-line @next/next/no-img-element -- снимок из public, размер уже под место */}
            <img src="/site/contacts.webp" alt="Зал чемпионата Казахстана 2026 в Алматы" className="absolute inset-0 size-full object-cover" data-testid="contacts-photo" />
          </div>
        </div>
        {hasAny ? (
          <div className="flex flex-wrap justify-center gap-x-8 gap-y-10">
            {contacts.phones.length > 0 && (
              <Column icon={<Phone className="size-5" />} label="Телефон" testId="contacts-phones">
                {contacts.phones.map((p) => (
                  <a key={p} href={tel(p)} className="hover:text-yellow-400">
                    {p}
                  </a>
                ))}
              </Column>
            )}
            {contacts.address && (
              <Column icon={<MapPin className="size-5" />} label="Адрес" testId="contacts-address">
                <span>{contacts.address}</span>
              </Column>
            )}
            {contacts.email && (
              <Column icon={<Mail className="size-5" />} label="E-mail" testId="contacts-email">
                <a href={'mailto:' + contacts.email} className="hover:text-yellow-400">
                  {contacts.email}
                </a>
              </Column>
            )}
          </div>
        ) : (
          <p className="m-0 text-center text-white/60" data-testid="contacts-empty">Контакты не указаны</p>
        )}
        {(point || hasSocial) && (
          <section className={`grid grid-cols-[minmax(0,1fr)] gap-6 rounded-[28px] bg-white/5 p-4 ring-1 ring-white/10 md:p-6 ${point ? 'lg:grid-cols-[minmax(0,1fr)_minmax(0,2.1fr)]' : ''}`} aria-label="На карте и в соцсетях">
            <div className="flex min-w-0 flex-col items-start justify-between gap-8 p-2 md:p-4">
              <h2 className={`${CONDENSED} m-0 text-3xl text-yellow-400 md:text-4xl`}>{point ? 'Как нас найти' : 'Мы в соцсетях'}</h2>
              <div className="flex flex-col gap-5">
                <Social social={social} />
                {/* Условия OpenStreetMap требуют назвать источник рядом с картой. */}
                {point && (
                  <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer" className="text-[12px] text-white/45 hover:text-white/75" data-testid="contacts-map-source">
                    © OpenStreetMap
                  </a>
                )}
              </div>
            </div>
            {point && (
              // `isolate` — слои Leaflet (z-index 400+) иначе встают поверх липкой шапки сайта.
              <div className="isolate h-80 overflow-hidden rounded-2xl md:h-[26rem]">
                <ContactMap lat={point.lat} lng={point.lng} label={contacts.address || 'ФНТ РК'} />
              </div>
            )}
          </section>
        )}
      </div>
    </SiteFrame>
  );
}
