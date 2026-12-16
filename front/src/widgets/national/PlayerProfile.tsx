'use client';

/* Свой профиль спортсмена не из сборной ✳ (22.11.2026, решение владельца
   продукта): та же шапка и блоки, что у профиля члена сборной, но по
   рейтинговой карточке — шапка (фигура и аватар — заглушки своего пола,
   место в листе), показатели, динамика рейтинга, личные встречи. Медкарты и
   плана подготовки нет — они только у членов сборной (им кабинет спортсмена
   открывает профиль сборной). Тот же вид — у страницы человека `/people/<id>`
   ✳ (24.11.2026, решение владельца продукта): ниже блоков — её роли
   (`children`); нет карточки — `fallback`. Свой профиль на телефоне — только шапка, блоки — страницами с «Меню»
   (`part`, `phoneHeroOnly`) ✳ (13.12.2026), как у члена сборной (`MemberProfile`). */

import { Spinner } from '@heroui/react';
import type { ReactNode } from 'react';

import { useRatingCard } from '@/entities/rating';

import type { ProfilePart } from './MemberProfile';
import { STATUS_DOT } from '@/widgets/rating';

import { ProfileBoard } from './profile/ProfileBoard';
import { ProfileHero } from './profile/Hero';
import { Kpis } from './profile/Kpis';
import { RatingBlock } from './profile/RatingBlock';
import { HeadToHead } from './profile/SideBlocks';

export function PlayerProfile({ userId, name, avatar, actions, children, fallback, part, phoneHeroOnly }: {
  userId: string;
  /** Имя — своему профилю без рейтинговой карточки: шапка с ним вместо одной строки «карточки нет». */
  name?: string;
  /** Фото учётки — у своего профиля ✳ (30.11.2026); без него — заглушка своего пола. */
  avatar?: string | null;
  /** Кнопки на шапке — у своего профиля «Изменить данные» ✳ (30.11.2026). */
  actions?: ReactNode;
  children?: ReactNode;
  fallback?: ReactNode;
  part?: ProfilePart;
  phoneHeroOnly?: boolean;
}) {
  return (
    <PlayerProfileView userId={userId} card={useRatingCard(userId)} fallback={fallback} name={name} avatar={avatar} actions={actions} part={part} phoneHeroOnly={phoneHeroOnly}>
      {children}
    </PlayerProfileView>
  );
}

/** Тот же профиль по уже загруженной карточке — экрану, который сам её
    перечитывает (карточка спортсмена после «Редактировать»). `ownPage` —
    это и есть страница карточки: ссылки «Вся история» на саму себя нет. */
export function PlayerProfileView({ userId, card, children, fallback, ownPage = false, name, avatar = null, actions, part, phoneHeroOnly = false }: {
  userId: string;
  card: ReturnType<typeof useRatingCard>;
  name?: string;
  avatar?: string | null;
  actions?: ReactNode;
  children?: ReactNode;
  fallback?: ReactNode;
  ownPage?: boolean;
  /** Только этот блок — страница блока (у спортсмена не из сборной есть рейтинг и личные встречи). */
  part?: ProfilePart;
  /** На телефоне — только шапка. */
  phoneHeroOnly?: boolean;
}) {
  if (card.loading && !card.data) return <Spinner className="m-auto self-center" />;
  const noCard = (
    <p className="m-0 p-6 text-[13px] text-neutral-500" data-testid="player-no-card">
      Рейтинговой карточки нет
    </p>
  );
  if (!card.data && !fallback && name)
    // Свой профиль без карточки ✳ (30.11.2026): зарегистрировался, в рейтинге ещё не играл — шапка с именем и
    // «Изменить данные» всё равно нужны, иначе контакты и фото не поменять.
    return (
      <div className="h-full min-h-0 overflow-y-auto " data-testid="player-profile">
        <div className="flex flex-col gap-4 p-4">
          <ProfileHero who={{ id: userId, name, region: '', birthYear: null, birthDate: null, sex: '', avatar, figure: null }} contacts={actions} />
          {noCard}
        </div>
      </div>
    );
  if (!card.data) return fallback ?? noCard;
  const r = card.data.profile;
  const history = card.data.history.filter((h) => !h.isReverted).slice().reverse();
  const h2h = <HeadToHead me={{ name: r.name, avatar: avatar ?? r.photo ?? null }} history={history} />;
  if (part)
    return (
      <div className="h-full min-h-0 overflow-y-auto " data-testid="player-profile-part" data-part={part}>
        <div className="flex flex-col gap-4 p-4">
          {part === 'rating' && (
            <>
              <Kpis rating={r.value} card={card} />
              <RatingBlock userId={userId} card={card} historyLink={!ownPage} />
            </>
          )}
          {part === 'h2h' && h2h}
        </div>
      </div>
    );
  // Каждый блок — своей страницей и на компьютере ✳ 16.12.2026 (просьба владельца продукта: «как на телефоне»).
  const rest = phoneHeroOnly ? 'hidden' : '';
  // Раскладка ✳ 17.12.2026 (просьба владельца продукта: «раскладка профиля не нравится»): отдельными контейнерами в два
  // ряда — шапка и рядом показатели два на два; ниже динамика рейтинга и рядом личные встречи; кнопки — в шапке.
  // Прежде всё шло столбцом: шапка во всю ширину почти пустая, а история уходила под край экрана.
  const ROW = 'grid gap-3 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]';
  const removedNote = r.removedAt ? (
    // Текстом в голове шапки, без плашки ✳ (27.11.2026, решение владельца продукта).
    <span className="flex items-center gap-2 text-[13px] font-semibold text-white/85" data-testid="card-removed">
      <span aria-hidden className="size-2 rounded-full bg-white" />
      Удалён из рейтинга {new Date(r.removedAt).toLocaleDateString('ru-RU')}
    </span>
  ) : undefined;
  return (
    <div className="h-full min-h-0 overflow-y-auto " data-testid="player-profile">
      {/* Широкий экран — `ProfileBoard` ✳ 17.12.2026; телефон — прежний столбец ниже. */}
      <ProfileBoard userId={userId} card={card} avatar={avatar ?? r.photo ?? null} ownPage={ownPage} actions={actions} badge={removedNote} heroOnly={phoneHeroOnly} />
      {children && <div className="hidden px-3 pb-3 md:block">{children}</div>}
      <div className="flex flex-col gap-3 p-3 md:hidden">
        <div className={ROW}>
        <ProfileHero
          who={{
            id: userId,
            name: r.name,
            region: r.region,
            birthYear: r.birthYear,
            birthDate: r.birthDate,
            sex: r.sex === 'm' || r.sex === 'f' ? r.sex : '',
            // Фото с карточки ✳ (09.12.2026), если вызывающий не дал своего.
            avatar: avatar ?? r.photo ?? null,
            figure: r.figure ?? null,
          }}
          contacts={actions}
          // Удалённый из рейтинга ✳ (27.11.2026) места в листе не занимает —
          // вместо места значок в шапке.
          place={r.removedAt ? undefined : card.data.place}
          danger={!!r.removedAt}
          badge={
            r.removedAt ? (
              // Текстом в голове шапки, без плашки ✳ (27.11.2026, решение владельца продукта).
              <span className="flex items-center gap-2 text-[13px] font-semibold text-white/85" data-testid="card-removed">
                <span aria-hidden className="size-2 rounded-full bg-shell-page" />
                Удалён из рейтинга {new Date(r.removedAt).toLocaleDateString('ru-RU')}
              </span>
            ) : undefined
          }
          // Статус — точкой на фото (зелёная — активен), подпись — в подсказке.
          avatarSlot={
            <span
              role="img"
              aria-label={r.statusLabel}
              title={r.statusLabel}
              data-testid="card-status"
              data-status={r.status}
              className={'block size-5 rounded-full ring-4 ring-white ' + STATUS_DOT[r.status]}
            />
          }
        />
          <div className={rest}>
            <Kpis rating={r.value} card={card} className="h-full grid-cols-1 sm:grid-cols-2 [&>*]:min-h-0" />
          </div>
        </div>
        <div className={ROW + ' items-start ' + rest}>
          <RatingBlock userId={userId} card={card} historyLink={!ownPage} />
          {h2h}
        </div>
        {children}
      </div>
    </div>
  );
}
