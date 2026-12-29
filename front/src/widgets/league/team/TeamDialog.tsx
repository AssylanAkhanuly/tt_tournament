'use client';

/* Команда окном ✳ (29.12.2026) — для Оргкомитета и руководителя клуба: та же заявка, что видит команда, с кнопками своей роли.
   Части — вкладками под названием (просьба владельца продукта: одним списком окно выходило длинным); шапка и вкладки на месте,
   прокручивается часть. «Туры» — у принятой заявки, «Доступ» — у своей команды, «Взнос» — кому сервер его отдал. */

import { Modal, Spinner, Tabs } from '@heroui/react';
import { useState } from 'react';

import { fetchTeamCard, useLoad } from '@/entities/league';
import { ModalSheet } from '@/shared/ui/ModalSheet';

import { TeamStatusChip } from './parts';
import { TeamAccess } from './TeamAccess';
import { TeamApplication } from './TeamApplication';
import { TEAM_VIEWS, type TeamAppView } from './teamViews';
import { TeamTours } from './TeamTours';

type Part = TeamAppView | 'tours' | 'access';

export function TeamDialog({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const team = useLoad(() => fetchTeamCard(id), id);
  const [asked, setAsked] = useState<Part>('info');
  const t = team.data;
  const changed = () => {
    team.reload();
    onChanged();
  };
  const parts: { id: Part; label: string }[] = t
    ? [
        ...TEAM_VIEWS.filter((v) => v.id !== 'payment' || !!t.payment),
        ...(t.status === 'accepted' ? [{ id: 'tours' as const, label: 'Туры' }] : []),
        ...(t.side === 'owner' ? [{ id: 'access' as const, label: 'Доступ' }] : []),
      ]
    : [];
  // Часть могла пропасть: заявку вернули — «Туров» больше нет.
  const part = parts.find((p) => p.id === asked)?.id ?? 'info';
  return (
    <ModalSheet isOpen onOpenChange={(open) => !open && onClose()} size="lg" className="rounded-3xl sm:max-w-2xl" tall testId="team-dialog">
      <Modal.Header>
        <Modal.Heading className="flex items-center gap-3 text-lg font-semibold">
          <span className="min-w-0 truncate">{t?.name ?? ''}</span>
          {t && <TeamStatusChip status={t.status} />}
        </Modal.Heading>
        {t && (
          <Tabs selectedKey={part} onSelectionChange={(key) => setAsked(String(key) as Part)} className="mt-3 -mr-10 max-md:mr-0">
            <Tabs.ListContainer className="overflow-x-auto">
              <Tabs.List aria-label="Части заявки">
                {parts.map((p) => (
                  <Tabs.Tab key={p.id} id={p.id} className="whitespace-nowrap" data-testid={'team-tab-' + p.id}>
                    {p.label}
                    <Tabs.Indicator />
                  </Tabs.Tab>
                ))}
              </Tabs.List>
            </Tabs.ListContainer>
          </Tabs>
        )}
      </Modal.Header>
      {/* Высота одна на все части: окно не прыгает при переключении. */}
      <Modal.Body className="flex flex-col gap-4 pb-6 md:min-h-[min(28rem,60vh)]">
        {team.error ? (
          <p className="m-0 text-[13px] text-red-600">{team.error}</p>
        ) : !t ? (
          <Spinner className="mx-auto my-10" />
        ) : part === 'tours' ? (
          // Таблица рассчитана на экран (тянется и отступает от краёв) — в окне высота по строкам.
          <div className="flex shrink-0 flex-col md:-m-3">
            <TeamTours team={t} onChanged={changed} />
          </div>
        ) : part === 'access' ? (
          <TeamAccess team={t} onChanged={changed} />
        ) : (
          <TeamApplication team={t} view={part} onChanged={changed} onGone={onClose} />
        )}
      </Modal.Body>
    </ModalSheet>
  );
}
