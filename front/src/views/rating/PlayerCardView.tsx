'use client';

/* Карточка спортсмена — публичная (ТЗ §3, экран Э0.4: «профиль игрока —
   рейтинг, статистика, история матчей»).

   Персональные данные ограничены рейтинговыми: п. 23.5 Положения разрешает
   публиковать только то, что нужно для идентификации спортсмена и работы
   рейтинга. Контакты и документы сюда не попадают вовсе — их нет в ответе.

   Председателю ГСК ✳ (10.09.2026) на той же карточке открывается правка — в
   полосе действий внизу одна кнопка «Редактировать» ✳ (03.11.2026, решение
   владельца продукта): исправленное значение и основание. «Зафиксировать
   неявку» и «Объединить» с карточки сняты тем же решением (ручки `no-show/` и
   `merge/` на сервере остались). Изменение рейтинга видно только здесь, в
   истории карточки: выпусков и апелляций нет.
   Отдельного экрана под правки нет намеренно: править
   значение, не видя истории, из которой оно сложилось, нельзя. Права всё
   равно проверяет сервер.

   Вид — профиль спортсмена ✳ (24.11.2026, решение владельца продукта: «это
   старый вид профиля»): тот же `PlayerProfileView`, что у кабинета спортсмена
   и страницы человека — шапка с фигурой и местом, показатели, динамика,
   личные встречи; ниже — история изменений таблицей со слагаемыми. */

import { Download, MoreHorizontal, UserPen } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { num2, ratingCardExportUrl, signed2, useRatingCard, type RatingEntry } from '@/entities/rating';
import { useSession } from '@/entities/session';
import { AthleteEditDialog, CorrectionDialog, RemoveDialog, RestoreButton } from '@/features/rating-admin';
import { EmptyBox } from '@/shared/kit/app';
import { downloadFile } from '@/shared/lib/download';
import { useInSiteFrame } from '@/shared/lib/siteFrame';
import { ActionMenu } from '@/shared/ui/MenuSheet';
import { PlayerProfileView } from '@/widgets/national';
import { RatingShell } from './RatingShell';

export function PlayerCardView({ userId }: { userId: string }) {
  const card = useRatingCard(userId);
  const { data, loading, error, reload } = card;
  const { isGskChairman, loading: sessionLoading } = useSession();
  // Правка — только в кабинете председателя (`/gsk/rating/<id>`); публичная карточка `/rating/<id>` — страница сайта
  // для всех, и для вошедшего тоже ✳ (04.12.2026, решение владельца продукта). Гостя из кабинета — на вход.
  const inSite = useInSiteFrame();
  const editor = isGskChairman && !inSite;
  const router = useRouter();
  const path = usePathname() ?? '';
  const leave = !sessionLoading && !isGskChairman && path.startsWith('/gsk');
  useEffect(() => {
    if (leave) router.replace('/login?next=' + encodeURIComponent(path));
  }, [leave, path, router]);
  const [done, setDone] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);

  const finish = (entry: RatingEntry) => {
    // Удаление и возврат полосой «Записано» не отмечаются ✳ (27.11.2026,
    // решение владельца продукта): видно по строке в шапке профиля.
    if (entry.kind === 'remove' || entry.kind === 'restore') setDone(null);
    else setDone(entry.kindLabel.replace(/\s*\(.*\)$/, '') + ': ' + signed2(entry.delta) + ' → ' + num2(entry.after));
    reload();
  };

  // «Редактировать» ✳ (03.11.2026) и «Удалить из рейтинга» ✳ (27.11.2026,
  // решение владельца продукта). Удалённому — только «Вернуть в рейтинг».
  const removed = Boolean(data?.profile.removedAt);
  // Редкие действия — в «⋯» ✳ (30.11.2026): личные данные и выгрузка истории в
  // Excel. Главные кнопки полосы остаются прежними: «Редактировать» значение и
  // «Удалить из рейтинга».
  const more = data && (
    <ActionMenu
      trigger={<MoreHorizontal size={18} />}
      ariaLabel="Ещё"
      title="Действия"
      testId="card-more"
      items={[
        ...(removed
          ? []
          : [{ id: 'details', label: 'Личные данные', icon: <UserPen size={16} />, testId: 'athlete-edit-open', onAction: () => setEditing(true) }]),
        {
          id: 'export',
          label: 'Выгрузить в Excel',
          icon: <Download size={16} />,
          testId: 'card-export',
          onAction: () => downloadFile(ratingCardExportUrl(userId)),
        },
      ]}
    />
  );
  // Кнопки председателя — плавающей стеклянной панелью внизу справа ✳ 17.12.2026 (просьба владельца продукта), над
  // содержимым, а не полосой подвала: та отрезала низ страницы. Под последней строкой — запас, чтобы её не закрыть.
  const actions =
    data && editor ? (
      removed ? (
        <span className="flex items-center gap-2">
          {more}
          <RestoreButton userId={userId} onDone={finish} />
        </span>
      ) : (
        <span className="flex items-center gap-2">
          {more}
          <RemoveDialog userId={userId} name={data.profile.name} onDone={finish} />
          <CorrectionDialog userId={userId} name={data.profile.name} current={data.profile.value} onDone={finish} />
        </span>
      )
    ) : undefined;

  return (
    <RatingShell bleed>
      {done && (
        <p
          data-testid="chairman-result"
          className="shrink-0 border-b border-green-200 bg-green-50 px-6 py-2.5 text-[0.8125rem] text-green-800"
        >
          Записано — {done}
        </p>
      )}
      {error && (
        <div className="p-6">
          <EmptyBox
            title={error.includes('карточк') ? 'Карточки нет' : 'Карточка не загрузилась'}
            text={
              error.includes('карточк')
                ? 'У этого спортсмена ещё нет рейтинговой карточки — он не сыграл ни одного рейтингового матча.'
                : error + '. Проверьте, что рейтинговый сервис запущен.'
            }
          />
        </div>
      )}
      {!error && loading && !data && <p className="px-6 py-6 text-[0.8125rem] text-neutral-500">Карточка загружается…</p>}
      {!error && data && (
        <PlayerProfileView userId={userId} card={card} ownPage>
          {/* Истории изменений на странице нет ✳ 17.12.2026 (решение владельца продукта: «убрать таблицу целиком»);
              под плавающими кнопками — запас, чтобы они не закрывали последний блок. */}
          {actions && <div aria-hidden className="h-16 max-md:h-32" />}
        </PlayerProfileView>
      )}
      {actions && (
        <div className="fixed right-6 bottom-6 z-30 rounded-2xl glass p-2 shadow-[0_20px_50px_color-mix(in_srgb,black_45%,transparent)] max-md:right-3 max-md:bottom-24" data-testid="card-actions">
          {actions}
        </div>
      )}
      {data && editor && (
        <AthleteEditDialog
          profile={data.profile}
          isOpen={editing}
          onOpenChange={setEditing}
          onSaved={() => {
            setDone(null);
            reload();
          }}
        />
      )}
    </RatingShell>
  );
}
