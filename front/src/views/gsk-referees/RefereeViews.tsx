'use client';

/* Судьи в кабинете председателя ГСК ✳ (30.11.2026; flows/05 Э5.5, Э5.6, Э5.12; REFEREES.md):
   - `/gsk/referees` — реестр судей (`RegistryTable`), строка ведёт в карточку;
   - `/gsk/referees/<id>` — карточка судьи: тот же `RefereeProfile`, что на `/people/<id>` (шапка с категорией,
     регионом и местом в рейтинге судей, показатели, «Динамика рейтинга», журнал начислений, история судейства),
     ✳ (08.12.2026, просьбы владельца продукта) без блока «В реестре судей» (категория — в шапке); документы судьи —
     внизу карточки, председатель решает их здесь;
     «Судьи» и «Документы» из меню сняты, страницы реестра и очереди — по адресу;
   - `/gsk/documents` — документы на проверке (`DocumentsTable` + `DocumentReviewPanel`);
   - `/gsk/referee-rating` ✳ (07.12.2026) — рейтинг судей за год (`RefereeRatingTable`), строка ведёт в карточку судьи.
   «Назад» на карточке нет — к реестру ведёт пункт меню «Судьи». Гостя и чужую роль уводит на вход (`useChairmanOnly`); права проверяет сервер. */

import { Spinner } from '@heroui/react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { ratingYears, useCatalog, useDocumentQueue, useRefereeCard, useRefereeRating, useRegistry, type RefereeDocument } from '@/entities/referee';
import { tournamentHref } from '@/entities/tournament';
import { DocumentReviewPanel } from '@/features/referee-document-review';
import { RatingShell } from '@/views/rating';
import { useChairmanOnly } from '@/views/rating/useChairmanOnly';
import { RefereeProfile } from '@/widgets/national';
import { DocumentsTable, RefereeRatingTable, RegistryTable } from '@/widgets/referees';

const cardHref = (id: string) => '/gsk/referees/' + id;

export function RefereeRegistryView() {
  const router = useRouter();
  const allowed = useChairmanOnly('/gsk/referees');
  const registry = useRegistry();
  return (
    <RatingShell active="Судьи" bleed>
      {allowed && (
        <RegistryTable rows={registry.data ?? []} loading={!registry.data && !registry.error} error={registry.error} onOpen={(id) => router.push(cardHref(id))} />
      )}
    </RatingShell>
  );
}

/** Разбор документа поверх списка: открытый документ, после решения — он же решённый. */
function useReview(reload: () => void) {
  const [open, setOpen] = useState<RefereeDocument | null>(null);
  const catalog = useCatalog();
  return {
    open: setOpen,
    panel: (onOpenReferee: (id: string) => void) => (
      <DocumentReviewPanel
        doc={open}
        catalog={catalog.data}
        onClose={() => setOpen(null)}
        onDecided={(d) => {
          setOpen(d);
          reload();
        }}
        onOpenReferee={onOpenReferee}
      />
    ),
  };
}

export function RefereeDocumentsView() {
  const router = useRouter();
  const allowed = useChairmanOnly('/gsk/documents');
  const queue = useDocumentQueue();
  const review = useReview(queue.reload);
  return (
    <RatingShell active="Документы" bleed>
      {allowed && (
        <>
          <DocumentsTable rows={queue.data ?? []} loading={!queue.data && !queue.error} error={queue.error} onOpen={review.open} />
          {review.panel((id) => router.push(cardHref(id)))}
        </>
      )}
    </RatingShell>
  );
}

export function RefereeCardView({ id }: { id: string }) {
  const allowed = useChairmanOnly(cardHref(id));
  const card = useRefereeCard(id);
  const [rev, setRev] = useState(0);
  // Решение по документу перечитывает и документы, и рейтинг: принятое удостоверение сразу даёт S2.
  const review = useReview(() => {
    card.reload();
    setRev((r) => r + 1);
  });
  // Карточка открывается из «Рейтинга судей» — он и подсвечен в меню ✳ (08.12.2026: «Судьи» из меню сняты).
  return (
    <RatingShell active="Рейтинг судей" bleed>
      {!allowed ? null : card.error ? (
        <p className="p-6 text-[13px] text-red-600" data-testid="referee-card-error">
          {card.error}
        </p>
      ) : !card.data ? (
        <Spinner className="m-auto self-center" />
      ) : (
        <>
          <RefereeProfile userId={id} tournamentHref={(tid) => tournamentHref('gsk', tid)} rev={rev}>
            {/* Документы судьи на проверке и решённые ✳ (08.12.2026, решение владельца продукта: председатель ГСК
                решает их здесь, а не отдельной очередью); строка открывает разбор — принять с баллами или отклонить. */}
            <section className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-neutral-200/80 bg-white" data-testid="referee-card-documents">
              <h2 className="m-0 px-5 pt-5 pb-3 text-[15px] font-semibold">Документы</h2>
              <DocumentsTable rows={card.data.documents} loading={false} error={null} withReferee={false} onOpen={review.open} testId="card-documents" />
            </section>
          </RefereeProfile>
          {review.panel(() => undefined)}
        </>
      )}
    </RatingShell>
  );
}

/** Рейтинг судей ✳ (07.12.2026; TZ.md §7.2, flows/05 Э5.5; REFEREES.md «Рейтинг судей»): рейтинг-лист за год,
    строка ведёт в карточку судьи — там же журнал начислений. */
export function RefereeRatingView() {
  const router = useRouter();
  const allowed = useChairmanOnly('/gsk/referee-rating');
  const years = ratingYears();
  const [year, setYear] = useState(years[0] ?? new Date().getFullYear());
  const rating = useRefereeRating(year);
  return (
    <RatingShell active="Рейтинг судей" bleed>
      {allowed && (
        <RefereeRatingTable
          rows={rating.data?.rows ?? []}
          loading={!rating.data && !rating.error}
          error={rating.error}
          year={year}
          years={years}
          onYear={setYear}
          onOpen={(id) => router.push(cardHref(id))}
        />
      )}
    </RatingShell>
  );
}
