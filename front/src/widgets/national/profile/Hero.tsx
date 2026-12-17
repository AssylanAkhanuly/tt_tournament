'use client';

/* Шапка профиля ✳ (22.11.2026, решения владельца продукта): у члена сборной
   два снимка — **аватар** (лицо) и **фигура** (снимок по пояс, до бёдер).

   - **Баннер — вся шапка во всю высоту**: линейный градиент бренда
     (тёмно-синий → голубой), справа фигура во всю высоту — загруженный снимок
     или контур игрока своего пола (заглушка ✳ 27.11.2026, `shared/lib/figure.ts`),
     позади неё огромная контурная цифра места в рейтинг-листе узкой «номерной»
     гарнитурой (как в карточке состава).
   - Слева на баннере белым: **аватар** — фото или лицо той же заглушки, кольцо
     — цвет допуска (зелёное — допущен, коралловое — истёк, серое — не внесён),
     корона — член национальной сборной; состав и группа, имя в две строки
     (фамилия, затем имя и отчество), сведения через черту — место в листе,
     возраст, регион, «в сборной с» (у члена сборной ✳ 06.12.2026 — в «Сведениях»); «написать», «позвонить»
     («Убрать из сборной» снят ✳ 06.12.2026).

   Снимки меняет только сам спортсмен ✳ (22.11.2026, решение владельца
   продукта): значок-камера у аватара и «Фигура» на баннере открывают окно —
   выбрать или перетащить файл, обрезать (`ImageDialog`); штабу кнопок нет. */

import { Tooltip } from '@heroui/react';
import { Camera, Crown, Mail, Phone } from 'lucide-react';
import type { ReactNode } from 'react';

import { AGE_GROUP_LABEL, dmy, setMemberImage, SQUAD_LABEL, type NationalMember } from '@/entities/national';
import type { useRatingCard } from '@/entities/rating';

import { placeholderOf } from '../RosterParts';
import { ImageDialog } from './ImageDialog';
import { CARD } from './ui';

/* Метки состава и группы — цветами брендбука QTT (шкала `qtt-*`) ✳ 06.12.2026. Классы целиком. */
const SQUAD_TONE = { main: 'bg-qtt-lime text-brand-950', extended: 'bg-qtt-sky text-brand-950' } as const;
const AGE_TONE = { adult: 'bg-qtt-peach text-brand-950', junior: 'bg-qtt-lilac text-white', cadet: 'bg-qtt-coral text-white' } as const;

/* Кольцо фото — цвет допуска. Классы целиком. */
const RING = { ok: 'ring-green-500', expired: 'ring-qtt-coral', none: 'ring-neutral-200' } as const;

export const yearsWord = (n: number) => (n % 10 === 1 && n % 100 !== 11 ? 'год' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? 'года' : 'лет');

/** Полных лет по дате рождения; без даты — по году. */
export function age(birthDate: string | null | undefined, birthYear: number | null) {
  const now = new Date();
  if (birthDate) {
    const [y, m, d] = birthDate.split('-').map(Number);
    return now.getFullYear() - y - (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d) ? 1 : 0);
  }
  return birthYear ? now.getFullYear() - birthYear : null;
}

function Contact({ href, label, value, tone, icon, testId }: { href: string; label: string; value: string; tone: string; icon: ReactNode; testId: string }) {
  return (
    <Tooltip>
      <Tooltip.Trigger>
        <a href={href} aria-label={label + ': ' + value} className={'grid size-10 place-items-center rounded-full text-white shadow-sm hover:brightness-110 ' + tone} data-testid={testId}>
          {icon}
        </a>
      </Tooltip.Trigger>
      <Tooltip.Content>{value}</Tooltip.Content>
    </Tooltip>
  );
}

function Fact({ label, value, accent }: { label: string; value: ReactNode; accent?: boolean }) {
  return (
    <div className="flex flex-col gap-0.5 border-l border-white/15 px-5 first:border-l-0 first:pl-0">
      <dd className={'m-0 text-[19px] leading-tight font-semibold tabular-nums ' + (accent ? 'text-qtt-peach' : 'text-white')}>{value}</dd>
      <dt className="text-[12px] text-white/60">{label}</dt>
    </div>
  );
}

/** Кто в шапке: общий вид для члена сборной и для любого спортсмена ✳
 *  (22.11.2026: свой профиль в кабинете спортсмена — по рейтинговой карточке). */
export type HeroPerson = {
  id: string;
  name: string;
  region: string;
  birthYear: number | null;
  birthDate: string | null;
  sex: '' | 'm' | 'f';
  avatar: string | null;
  figure: string | null;
};

/** Шапка профиля без сборной: баннер-градиент с фигурой и местом в листе,
 *  аватар, имя, сведения. Сборная добавляет своё слотами (`Hero` ниже). */
export function ProfileHero({ who, place, tag, tags, badge, danger = false, joined, ring, crown, contacts, avatarSlot, figureSlot, facts = true }: {
  who: HeroPerson;
  /** Сведения под именем (место, возраст, регион, «в сборной с»); у члена сборной они в «Сведениях» справа ✳ 06.12.2026. */
  facts?: boolean;
  place?: number;
  /** Строка бренда над именем (у сборной — состав и группа). */
  tag?: string;
  /** Цветные метки над именем вместо строки `tag` ✳ (06.12.2026, у сборной — состав и группа). */
  tags?: ReactNode;
  /** Строка в голове шапки, поверх неё, — например «Удалён из рейтинга» ✳ (27.11.2026). */
  badge?: ReactNode;
  /** Красная шапка — человек удалён из рейтинга ✳ (27.11.2026). */
  danger?: boolean;
  /** «В сборной с». */
  joined?: string | null;
  /** Кольцо фото — цвет допуска; нет — белое. */
  ring?: keyof typeof RING;
  crown?: boolean;
  contacts?: ReactNode;
  avatarSlot?: ReactNode;
  figureSlot?: ReactNode;
}) {
  const [surname, ...rest] = who.name.split(/\s+/);
  const years = age(who.birthDate, who.birthYear);
  const face = { id: who.id, person: { sex: who.sex }, avatar: who.avatar };
  return (
    <section
      className={
        CARD +
        ' relative min-h-72 overflow-hidden border-0 text-white ' +
        (danger
          ? 'bg-[linear-gradient(110deg,var(--color-red-950)_0%,var(--color-red-800)_45%,var(--color-red-600)_100%)]'
          : 'bg-[linear-gradient(110deg,var(--color-brand-700)_0%,var(--color-brand-600)_45%,color-mix(in_srgb,var(--color-brand-500)_70%,var(--color-brand-600))_100%)]')
      }
      data-testid="member-hero"
      data-danger={danger ? 'yes' : undefined}
    >
      {badge && <div className="absolute top-4 left-6 z-10">{badge}</div>}
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden" data-testid="member-banner">
        {place && (
          <span
            className="absolute top-1/2 right-44 translate-x-1/3 -translate-y-1/2 font-[family-name:var(--font-jersey)] font-extrabold tracking-tighter text-[300px] leading-[0.72] text-transparent tabular-nums select-none [-webkit-text-stroke:1.5px_color-mix(in_srgb,white_28%,transparent)] max-lg:hidden"
            data-testid="member-place"
          >
            {place}
          </span>
        )}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={who.figure ?? placeholderOf(face)}
          alt=""
          // Контур-заглушка на тёмной шапке — белым ✳ (27.11.2026).
          className={'absolute right-6 bottom-0 h-[94%] w-auto max-w-[32%] object-contain object-bottom max-md:hidden ' + (who.figure ? '' : 'opacity-70 brightness-0 invert')}
          data-testid="member-figure"
          data-photo={who.figure ? 'yes' : 'no'}
        />
      </div>
      {figureSlot && <span className="absolute top-3 right-3 z-10">{figureSlot}</span>}
      <div className="relative flex min-h-72 flex-wrap items-center gap-x-8 gap-y-5 p-6 md:pr-[34%]">
        <div className="relative shrink-0">
          <div
            className={'grid size-32 place-items-center overflow-hidden rounded-full border-4 border-white max-md:size-24 2xl:size-36 bg-[linear-gradient(180deg,var(--card),var(--color-neutral-100))] ' + (ring ? 'ring-4 ' + RING[ring] : '')}
            data-testid="member-photo-ring"
            data-status={ring ?? ''}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={who.avatar ?? placeholderOf(face)}
              alt={who.name}
              className={'size-full object-cover ' + (who.avatar ? '' : 'origin-top scale-[1.2] object-top')}
              data-testid="member-photo"
              data-photo={who.avatar ? 'yes' : 'no'}
            />
          </div>
          {crown && (
            <Tooltip>
              <Tooltip.Trigger
                aria-label="В национальной сборной"
                className="absolute -top-1 right-0 grid size-10 place-items-center rounded-full bg-shell-page text-qtt-peach shadow-md"
                data-testid="member-crown"
              >
                <Crown size={20} className="fill-current" />
              </Tooltip.Trigger>
              <Tooltip.Content>В национальной сборной</Tooltip.Content>
            </Tooltip>
          )}
          {avatarSlot && <span className="absolute right-1 bottom-1">{avatarSlot}</span>}
        </div>
        <div className="flex min-w-0 flex-1 flex-col">
          {tags ? <div className="flex flex-wrap gap-2">{tags}</div> : tag && <span className="text-[12px] font-semibold tracking-wide text-brand-200 uppercase">{tag}</span>}
          <h1 className="m-0 mt-1 text-[34px] leading-[1.1] font-bold tracking-tight text-white [overflow-wrap:anywhere] max-md:text-[26px]" data-testid="member-name">
            <span className="block">{surname}</span> <span className="block">{rest.join(' ')}</span>
          </h1>
          {facts && (
          <dl className="m-0 mt-5 flex flex-wrap gap-y-3">
            {place && <Fact label="Место в листе" value={'№ ' + place} accent />}
            {years !== null && <Fact label="Возраст" value={years + ' ' + yearsWord(years)} />}
            {who.region && <Fact label="Регион" value={who.region} />}
            {joined && <Fact label="В сборной с" value={dmy(joined)} />}
          </dl>
          )}
          {contacts && <div className="mt-5 flex flex-wrap items-center gap-2">{contacts}</div>}
        </div>
      </div>
    </section>
  );
}

export function Hero({ member, card, onChanged, actions }: {
  actions?: ReactNode;
  member: NationalMember;
  card: ReturnType<typeof useRatingCard>;
  onChanged: () => void;
}) {
  const p = member.person;
  const pr = member.profile;
  // «Убрать из сборной» с шапки снят ✳ (06.12.2026, просьба владельца продукта).
  const hasContacts = !!(pr?.email || pr?.phone || actions);
  // Снимки меняет только сам спортсмен (сервер: `access.images`).
  const canImages = member.access.images;
  return (
    <ProfileHero
      who={{
        id: member.id,
        name: p.name,
        region: p.region,
        birthYear: p.birthYear,
        birthDate: pr?.birthDate ?? null,
        sex: p.sex,
        avatar: pr?.avatar ?? member.avatar,
        figure: member.figure,
      }}
      place={card.data?.place}
      tags={
        <>
          <span className={'rounded-full px-3 py-1 text-[12px] font-semibold ' + SQUAD_TONE[member.squad]} data-testid="member-tag-squad">
            {SQUAD_LABEL[member.squad]} состав
          </span>
          <span className={'rounded-full px-3 py-1 text-[12px] font-semibold ' + AGE_TONE[member.ageGroup]} data-testid="member-tag-age">
            {AGE_GROUP_LABEL[member.ageGroup]}
          </span>
        </>
      }
      joined={pr?.joined ?? null}
      ring={member.clearance.status}
      // Место, возраст, регион и «в сборной с» — в «Сведениях» справа ✳ (06.12.2026, просьба владельца продукта).
      facts={false}
      crown
      contacts={
        hasContacts && (
          <>
            {pr?.email && <Contact href={'mailto:' + pr.email} label="Написать" value={pr.email} tone="bg-qtt-blue" icon={<Mail size={17} />} testId="member-mail" />}
            {pr?.phone && <Contact href={'tel:' + pr.phone} label="Позвонить" value={pr.phone} tone="bg-qtt-teal" icon={<Phone size={17} />} testId="member-call" />}
            {actions}
          </>
        )
      }
      figureSlot={
        canImages && (
          <ImageDialog save={(f) => setMemberImage(member.id, 'figure', f)} kind="figure" has={!!member.figure} onChanged={onChanged}>
            <span className="flex items-center gap-1.5 rounded-full bg-white/90 px-3 py-1.5 text-[12px] font-medium text-neutral-700 shadow-sm hover:bg-shell-page">
              <Camera size={14} /> Фигура
            </span>
          </ImageDialog>
        )
      }
      avatarSlot={
        canImages && (
          <ImageDialog save={(f) => setMemberImage(member.id, 'avatar', f)} kind="avatar" has={!!member.avatar} onChanged={onChanged}>
            <span className="grid size-9 place-items-center rounded-full border-2 border-white bg-brand-500 text-white shadow-md hover:brightness-110">
              <Camera size={15} />
            </span>
          </ImageDialog>
        )
      }
    />
  );
}
