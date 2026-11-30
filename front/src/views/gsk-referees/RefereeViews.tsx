'use client';

/* Судьи в кабинете председателя ГСК ✳ (30.11.2026; flows/05 Э5.5, Э5.6, Э5.12; REFEREES.md):
   - `/gsk/referees` — реестр судей (`RegistryTable`), строка ведёт в карточку;
   - `/gsk/referees/<id>` — карточка судьи: тот же `RefereeProfile`, что на `/people/<id>` (показатели и
     история судейства), между ними — «В реестре судей» (категория и чем подтверждена), ниже — документы
     судьи той же таблицей, что очередь, с разбором по строке;
   - `/gsk/documents` — документы на проверке (`DocumentsTable` + `DocumentReviewPanel`).
   «Назад» на карточке нет — к реестру ведёт пункт меню «Судьи». Гостя и чужую роль уводит на вход (`useChairmanOnly`); права проверяет сервер. */

import { Spinner } from '@heroui/react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { useCatalog, useDocumentQueue, useRefereeCard, useRegistry, type RefereeDocument } from '@/entities/referee';
import { tournamentHref } from '@/entities/tournament';
import { DocumentReviewPanel } from '@/features/referee-document-review';
import { RatingShell } from '@/views/rating';
import { useChairmanOnly } from '@/views/rating/useChairmanOnly';
import { RefereeProfile } from '@/widgets/national';
import { DocumentsTable, RegistryCard, RegistryTable } from '@/widgets/referees';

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
  const review = useReview(card.reload);
  return (
    <RatingShell active="Судьи" bleed>
      {!allowed ? null : card.error ? (
        <p className="p-6 text-[13px] text-red-600" data-testid="referee-card-error">
          {card.error}
        </p>
      ) : !card.data ? (
        <Spinner className="m-auto" />
      ) : (
        <>
          <RefereeProfile
            userId={id}
            tournamentHref={(tid) => tournamentHref('gsk', tid)}
            lead={<RegistryCard row={card.data} />}
          >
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
