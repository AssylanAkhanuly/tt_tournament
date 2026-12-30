"use client";

/* Одна заявка на несколько разрядов ✳ (30.12.2026, просьба федерации; ADMISSION.md «Одна заявка на несколько разрядов»): шаг
   «Разряды» — карточками, дальше по шагу на каждый отмеченный: пара, команда, у тренера — и спортсмены одиночного; спортсмену в
   одиночном выбирать некого, шага нет. У турнира с документами последним шагом тренера — «Документы». Уходит целиком: отказ
   открывает шаг своего разряда. */

import { Button, Modal, toast, useOverlayState } from "@heroui/react";
import { FilePlus } from "lucide-react";
import { useState } from "react";

import {
  ApplicationRefused, eventPhoto, fetchApplicationCandidates, NO_SIDES, SidesBuilder, sidesOf, submitEntry, useApplicationDocuments,
  type EventEntry, type SidesState,
} from "@/entities/tournament";
import { eventLabel } from "@/shared/lib/events";
import { ChoiceCards } from "@/shared/ui/ChoiceCards";
import { ModalSheet } from "@/shared/ui/ModalSheet";
import { Stepper } from "@/shared/ui/Stepper";

import { ApplicationDocuments } from "./ApplicationDocuments";
import { AthletePicker, athleteDetails, FeeChip } from "./AthletePicker";

type Props = {
  tournamentId: string;
  as: string;
  /** Спортсмен заявляет себя; у тренера — пусто. */
  me?: string;
  events: EventEntry[];
  onSubmitted: () => void;
};

export function EventEntryDialog(p: Props) {
  const state = useOverlayState();
  return (
    <Modal state={state}>
      <Button variant="primary" className="rounded-xl max-md:h-12 max-md:w-full max-md:rounded-2xl max-md:text-[15px]" data-testid="event-entry-open">
        <FilePlus size={16} /> Подать заявку
      </Button>
      <ModalSheet size="lg" className="rounded-xl sm:max-w-[min(56rem,calc(100vw-2rem))]" testId="event-entry" tall>
        {/* Внутри окна: закрыли — выбранное забыто. */}
        <Steps {...p} onClose={state.close} />
      </ModalSheet>
    </Modal>
  );
}

function Steps({ tournamentId, as, me, events, onSubmitted, onClose }: Props & { onClose: () => void }) {
  const [step, setStep] = useState(0);
  const [picked, setPicked] = useState<string[]>([]);
  const [sides, setSides] = useState<Record<string, SidesState>>({});
  const [singles, setSingles] = useState<Record<string, Map<string, string>>>({});
  const [busy, setBusy] = useState(false);
  const [refusal, setRefusal] = useState<{ event: string | null; error: Error } | null>(null);
  const docs = useApplicationDocuments(tournamentId, !me);
  const self = !!me;

  const chosen = events.filter((e) => picked.includes(e.id));
  const asks = chosen.filter((e) => !(self && e.discipline === "singles"));
  const showDocs = !self && !!docs.data && (docs.data.required || docs.data.documents.length > 0);
  const steps = ["Разряды", ...asks.map(eventLabel), ...(showDocs ? ["Документы"] : [])];
  const event = step > 0 ? asks[step - 1] : undefined;
  const last = step === steps.length - 1;

  const draftOf = (e: EventEntry) => sides[e.id] ?? NO_SIDES;
  /** Кто заявлен в разряд; `null` — ещё не собрано. */
  const listOf = (e: EventEntry): { title: string; athletes: { id: string; name: string }[] }[] | null => {
    if (e.discipline !== "singles") {
      const list = sidesOf(e.discipline, draftOf(e), self);
      return list && list.map((s) => ({ title: s.title, athletes: [...(me ? [{ id: me, name: "" }] : []), ...s.athletes] }));
    }
    if (me) return [{ title: "", athletes: [{ id: me, name: "" }] }];
    const people = [...(singles[e.id] ?? [])].map(([id, name]) => ({ title: "", athletes: [{ id, name }] }));
    return people.length ? people : null;
  };
  const people = [...new Map(chosen.flatMap((e) => (listOf(e) ?? []).flatMap((s) => s.athletes)).map((a) => [a.id, a])).values()];
  const docsMissing = !!docs.data?.required && people.some((a) => !docs.data!.documents.some((d) => d.athlete.id === a.id));
  const ready = step === 0 ? chosen.length > 0 : event ? listOf(event) !== null : !docsMissing;

  // Отказ показывает шаг своего разряда; если шага у него нет (одиночный спортсмена) — первый.
  const mine = refusal && (refusal.event === (event?.id ?? null) || (step === 0 && !asks.some((e) => e.id === refusal.event)) || (last && !event));
  const errors = mine && refusal.error instanceof ApplicationRefused ? refusal.error.errors : [];
  const reasons = new Map(event ? errors.filter((e) => e.athleteId && e.athleteId !== me).map((e) => [e.athleteId!, e.detail]) : []);
  const common = !mine ? [] : [...new Set(errors.filter((e) => !e.athleteId || !reasons.has(e.athleteId)).map((e) => e.detail))];
  const texts = mine && !common.length && !reasons.size ? [refusal.error.message] : common;
  const where = step === 0 && refusal?.event ? events.find((e) => e.id === refusal.event) : undefined;

  function go(i: number) {
    setStep(i);
  }

  async function next() {
    if (!last) return go(step + 1);
    setBusy(true);
    setRefusal(null);
    try {
      await submitEntry(tournamentId, as, chosen.map((e) => ({ id: e.id, sides: listOf(e)!.map((s) => ({ title: s.title, athleteIds: s.athletes.map((a) => a.id) })) })));
      toast.success("Заявка подана");
      onClose();
      onSubmitted();
    } catch (e) {
      const at = e instanceof ApplicationRefused ? e.event : null;
      setRefusal({ event: at, error: e as Error });
      if (at) setStep(asks.findIndex((a) => a.id === at) + 1);
      setBusy(false);
    }
  }

  return (
    <>
      <Modal.Header>
        <Modal.Heading className="text-lg font-semibold">Заявка на турнир</Modal.Heading>
      </Modal.Header>
      <Modal.Body className="flex flex-col gap-4 pt-3">
        {steps.length > 1 && (
          <div className={"mx-auto w-full shrink-0 " + (steps.length > 3 ? "max-w-2xl" : "max-w-96")}>
            <Stepper steps={steps} current={step} onPick={go} testId="event-entry-steps" />
          </div>
        )}
        {step === 0 && (
          <ChoiceCards
            label="Разряды"
            value={picked}
            options={events.map((e) => ({ id: e.id, label: eventLabel(e), photo: eventPhoto(e), note: e.entered ? "Заявка подана" : e.closed ?? (e.until ? "До " + e.until.split("-").reverse().join(".") : undefined), disabled: e.entered || !!e.closed }))}
            onPick={(id) => {
              setPicked((v) => (v.includes(id) ? v.filter((x) => x !== id) : [...v, id]));
              setRefusal(null);
            }}
            testId="event-entry-events"
          />
        )}
        {event && event.discipline === "singles" && (
          <AthletePicker key={event.id} tournamentId={event.id} as={as} value={singles[event.id] ?? new Map()} onChange={(v) => { setSingles((s) => ({ ...s, [event.id]: v })); setRefusal(null); }} reasons={reasons} />
        )}
        {event && event.discipline !== "singles" && (
          <SidesBuilder
            key={event.id}
            me={self}
            discipline={event.discipline}
            value={draftOf(event)}
            onChange={(v) => { setSides((s) => ({ ...s, [event.id]: v })); setRefusal(null); }}
            find={(q) => fetchApplicationCandidates(event.id, as, q)}
            details={athleteDetails}
            extra={(a) => a.fee && <FeeChip fee={a.fee} year={a.feeYear} />}
            reasons={reasons}
          />
        )}
        {step > 0 && !event && docs.data && <ApplicationDocuments tournamentId={tournamentId} athletes={people} docs={docs.data} onChanged={docs.reload} />}
        {texts.map((text) => (
          <p key={text} className="m-0 text-[13px] text-red-600" role="alert" data-testid="event-entry-error">{where ? eventLabel(where) + ": " + text : text}</p>
        ))}
      </Modal.Body>
      <Modal.Footer>
        <Button variant="tertiary" className="rounded-xl" onPress={step ? () => go(step - 1) : onClose} data-testid="event-entry-back">{step ? "Назад" : "Отмена"}</Button>
        <Button variant="primary" className="rounded-xl" isDisabled={!ready || busy} onPress={() => void next()} data-testid="event-entry-next">{last && chosen.length ? "Подать заявку" : "Далее"}</Button>
      </Modal.Footer>
    </>
  );
}
