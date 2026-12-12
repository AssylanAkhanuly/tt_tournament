'use client';

/* «Документы заявок» ✳ (09.12.2026; ADMISSION.md «Документы к заявке»): все файлы к заявкам турнира по спортсменам — для
   председателя ГСК, администратора федерации, главного судьи и врача (смотреть, решения по файлам нет — по флоу
   заявку проверяет система). Кнопка — в полосе «Спортсменов»; турнир без документов — кнопки нет. */

import { Button, Modal } from '@heroui/react';
import { FileText, Files } from 'lucide-react';
import { useState } from 'react';

import { dmyOf, useApplicationDocuments } from './documentsFormat';
import { ModalSheet } from '@/shared/ui/ModalSheet';

export function DocumentsReview({ tournamentId }: { tournamentId: string }) {
  const [open, setOpen] = useState(false);
  const docs = useApplicationDocuments(tournamentId);
  const list = docs.data?.documents ?? [];
  if (!docs.data || (!docs.data.required && list.length === 0)) return null;
  // По спортсменам ✳ (09.12.2026: документ — у каждого спортсмена), под именем — кто приложил.
  const byApplicant = new Map<string, { name: string; by: string; items: typeof list }>();
  for (const d of list) {
    const g = byApplicant.get(d.athlete.id) ?? { name: d.athlete.name, by: d.applicant.name, items: [] };
    g.items.push(d);
    byApplicant.set(d.athlete.id, g);
  }
  return (
    <>
      <Button variant="secondary" className="rounded-xl" onPress={() => setOpen(true)} data-testid="documents-review-open">
        <Files size={16} /> Документы заявок · {list.length}
      </Button>
      <ModalSheet size="md" testId="documents-review" isOpen={open} onOpenChange={setOpen}>
        <Modal.CloseTrigger aria-label="Закрыть" />
        <Modal.Header>
          <Modal.Heading className="text-lg font-semibold">Документы заявок</Modal.Heading>
        </Modal.Header>
        <Modal.Body className="flex flex-col gap-4">
          {byApplicant.size === 0 && <p className="m-0 text-[13px] text-neutral-500">Документов нет</p>}
          {[...byApplicant.entries()].map(([id, g]) => (
            <section key={id} className="flex flex-col gap-1" data-testid="documents-review-applicant">
              <h3 className="m-0 text-[14px] font-semibold">{g.name}</h3>
              <span className="text-[12px] text-neutral-500">{g.by}</span>
              {g.items.map((d) => (
                <a key={d.id} href={d.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-[13px] text-brand-700 hover:underline" data-testid="documents-review-file">
                  <FileText size={14} /> {d.name}
                  <span className="text-neutral-400">· {dmyOf(d.uploadedAt)}</span>
                </a>
              ))}
            </section>
          ))}
        </Modal.Body>
      </ModalSheet>
    </>
  );
}
