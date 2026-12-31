'use client';

/* «Сборная» на главной ✳ (30.12.2026, просьба владельца продукта: «снимки игроков — на главную»): основной состав теми же
   карточками, что на странице «Сборные», лентой — листают пальцем, мышью и с клавиатуры. Мужчины и женщины через одного:
   видны сразу и те и другие. Снимки — настоящие, присланы федерацией, убран только фон (SITE.md «Снимки сборной»). */

import Link from 'next/link';
import { A11y, Keyboard } from 'swiper/modules';
import { Swiper, SwiperSlide } from 'swiper/react';
import 'swiper/css';

import type { LandingAthlete } from '@/server/site/landing';
import { T } from '@/shared/i18n/Site';

import { PersonCard } from '../PersonCard';
import type { Person } from '../teamPeople';
import { Head } from './courtKit';
import { HEAD_LINK, INNER } from './courtStyles';

/** Через одного; кончились одни — дальше другие подряд. */
const mixed = (a: LandingAthlete[], b: LandingAthlete[]) => Array.from({ length: Math.max(a.length, b.length) }, (_, i) => [a[i], b[i]]).flat().filter(Boolean);

const person = (a: LandingAthlete): Person => ({ ...a, place: a.listPlace, side: null, role: null, href: `/rating/${a.id}`, achievements: [] });

export function Squad({ athletes }: { athletes: LandingAthlete[] }) {
  // Без снимка в ленту не попадает: контур вместо человека на главной ни к чему.
  const shown = athletes.filter((a) => a.figure || a.photo);
  if (!shown.length) return null;
  const people = mixed(shown.filter((a) => a.sex !== 'f'), shown.filter((a) => a.sex === 'f'));
  return (
    <section className={`${INNER} pt-14 md:pt-24`} data-testid="site-squad">
      <Head title="Сборная"><Link href="/teams" className={HEAD_LINK}><T>Весь состав</T></Link></Head>
      <Swiper modules={[A11y, Keyboard]} slidesPerView="auto" spaceBetween={16} keyboard={{ enabled: true, onlyInViewport: true }} a11y={{ slideLabelMessage: '' }} grabCursor>
        {people.map((a) => (
          <SwiperSlide key={a.id} className="!w-[62vw] !max-w-[17.5rem]">
            <PersonCard as="div" p={person(a)} tone={a.sex === 'f' ? 'f' : 'm'} testId="squad-athlete" />
          </SwiperSlide>
        ))}
      </Swiper>
    </section>
  );
}
