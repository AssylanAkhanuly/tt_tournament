'use client';

/* Профиль члена сборной ✳ (22.11.2026, образцы владельца продукта — Orbix
   «Player Profile» и Athlitiq, совмещённые; прежний вид «Mon profil» снят).
   Серая страница, белые карточки с промежутком — так в обоих образцах
   (отступление от правила «от края до края» — по прямой просьбе владельца
   продукта для этого экрана). Две колонки:

   - **слева** — шапка-«герой» (`profile/Hero`: фото с кольцом допуска и
     короной, состав и группа, имя, место в листе, возраст, регион, «в сборной
     с», связь); карточки показателей (`profile/Kpis`: рейтинг, матчей, доля
     побед, форма — с мини-графиками); динамика рейтинга (`profile/RatingBlock`,
     график с периодом); ниже рядом — пункты подготовки (`profile/PlanSteps`,
     степпер) и личные встречи (`profile/SideBlocks`);
   - **справа** (прилипает при прокрутке) — сведения (`profile/Facts`: состав,
     группа, личный тренер — штабу с выбором), медкарта, спортивная карточка.

   Вкладок разделов нет: разделы открываются из блоков. Блок показывается
   тому, кому сервер открыл раздел (`member.access`). На узком экране колонки
   встают одна под другой.

   Блоки по страницам ✳ (13.12.2026, просьба владельца продукта): в своём кабинете спортсмена на телефоне профиль — только
   шапка (`phoneHeroOnly`), остальные блоки — отдельные страницы, строками на «Меню» (`part`: рейтинг — показатели с
   динамикой, пункты подготовки, личные встречи, сведения). На широком экране профиль прежний. */

/** Блок профиля своей страницей. */
export type ProfilePart = 'rating' | 'points' | 'h2h' | 'facts';

import type { ReactNode } from 'react';

import { fetchPlans, useLoad, type NationalMember } from '@/entities/national';
import { useRatingCard } from '@/entities/rating';

import { PlanBoard } from './PlanBoard';
import { Facts } from './profile/Facts';
import { Hero } from './profile/Hero';
import { Kpis } from './profile/Kpis';
import { PlanSteps } from './profile/PlanSteps';
import { RatingBlock } from './profile/RatingBlock';
import { HeadToHead, MedStatus, SportLink } from './profile/SideBlocks';

export function MemberProfile({
  member,
  onOpenPlan,
  onOpenHistory,
  onOpenMedical,
  onOpenSport,
  onChanged,
  heroActions,
  part,
  phoneHeroOnly = false,
}: {
  member: NationalMember;
  /** Только этот блок — страница блока. */
  part?: ProfilePart;
  /** Только шапка: блоки — своими страницами (на телефоне — с «Меню», на компьютере — из меню под карточкой человека) ✳ 16.12.2026. */
  phoneHeroOnly?: boolean;
  /** Кнопки на шапке — своему профилю в кабинете спортсмена «Изменить данные» ✳ (30.11.2026). */
  heroActions?: ReactNode;
  onOpenPlan: () => void;
  onOpenHistory: () => void;
  onOpenMedical: () => void;
  onOpenSport: () => void;
  onChanged: () => void;
}) {
  const card = useRatingCard(member.person.id);
  const showPlans = member.access.plans;
  const plans = useLoad(() => (showPlans ? fetchPlans(member.id) : Promise.resolve([])), member.id + (showPlans ? ':plans' : ''));
  const plan = plans.data ? (plans.data.find((x) => x.id === member.plan?.planId) ?? plans.data[0] ?? null) : null;
  const canEdit = member.access.roster;
  const planSteps = showPlans && <PlanSteps plans={plans.data} error={plans.error} plan={plan} onOpenPlan={onOpenPlan} onOpenHistory={onOpenHistory} full={part === 'points'} />;
  const h2h = (
    <HeadToHead
      me={{
        name: member.person.name,
        avatar: member.profile?.avatar ?? null,
      }}
      history={
        card.data
          ? card.data.history
              .filter((h) => !h.isReverted)
              .slice()
              .reverse()
          : card.error
            ? []
            : null
      }
    />
  );
  const kpis = <Kpis rating={member.person.rating ? Number(member.person.rating) : null} card={card} />;
  const ratingBlock = <RatingBlock userId={member.person.id} card={card} />;
  const facts = <Facts member={member} canEdit={canEdit} onChanged={onChanged} place={card.data?.place} />;
  // Пункты подготовки и сведения своей страницей — без серого поля и обёртки ✳ (13–14.12.2026, просьбы владельца продукта).
  if (part === 'facts')
    return (
      <div className="h-full min-h-0 overflow-y-auto bg-shell-page md:bg-transparent" data-testid="member-profile-part" data-part={part}>
        {/* На компьютере — своим контейнером над узором ✳ 16.12.2026. */}
        <div className="md:m-3 md:overflow-hidden md:rounded-3xl md:border md:border-white/10 md:bg-[color-mix(in_srgb,var(--color-sky-700)_55%,transparent)]">
          <Facts member={member} canEdit={canEdit} onChanged={onChanged} place={card.data?.place} bare />
        </div>
      </div>
    );
  if (part === 'points')
    return (
      <div className="h-full min-h-0 overflow-y-auto bg-shell-page pb-28 md:bg-transparent md:pb-0" data-testid="member-profile-part" data-part={part}>
        {planSteps}
        {/* Весь план — здесь же, вместо кнопки «Весь план» ✳ (13.12.2026, просьба владельца продукта). */}
        <PlanBoard memberId={member.id} canCreate={member.access.planAuthor} onChanged={onChanged} />
      </div>
    );
  if (part)
    return (
      <div className="h-full min-h-0 overflow-y-auto bg-shell-canvas md:bg-transparent" data-testid="member-profile-part" data-part={part}>
        <div className="flex flex-col gap-4 p-4">
          {part === 'rating' && (
            <>
              {kpis}
              {ratingBlock}
            </>
          )}
          {part === 'h2h' && h2h}
        </div>
      </div>
    );
  // Блоки, которые на телефоне своего кабинета уходят на отдельные страницы.
  // Каждый блок — своей страницей и на компьютере ✳ 16.12.2026 (просьба владельца продукта: «как на телефоне»).
  const rest = phoneHeroOnly ? 'hidden' : '';
  return (
    <div className="h-full min-h-0 overflow-y-auto bg-shell-canvas md:bg-transparent" data-testid="member-profile">
      <div className={'grid gap-4 p-4 ' + (phoneHeroOnly ? '' : 'xl:grid-cols-[minmax(0,1fr)_22rem] xl:items-start')}>
        <div className="flex min-w-0 flex-col gap-4">
          <Hero member={member} card={card} onChanged={onChanged} actions={heroActions} />
          <div className={'flex flex-col gap-4 ' + rest}>
            {kpis}
            {ratingBlock}
          </div>
          <div className={'grid gap-4 lg:grid-cols-2 ' + rest}>
            {planSteps}
            {h2h}
          </div>
        </div>
        <div className={'flex flex-col gap-4 xl:sticky xl:top-4 ' + rest}>
          {facts}
          {member.access.medical !== null && <MedStatus member={member} onOpenMedical={onOpenMedical} />}
          {member.access.sport && <SportLink onOpen={onOpenSport} />}
        </div>
      </div>
    </div>
  );
}
