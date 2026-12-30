"use client";

/* «Подать заявку» за своих спортсменов ✳ (19.11.2026, ROLES.md роль 12 —
   «Заявка на старт»; ADMISSION.md). Окно: поиск, кандидаты списком (сервер
   отдаёт только тех, кого этот заявитель может заявить и кого в турнире ещё
   нет), можно отметить нескольких, «Подать заявку (N)» в подвале.

   Заявка проходит целиком или не проходит: при отказе окно остаётся открытым,
   отмеченные — отмеченными, у каждого спортсмена с причиной она подписана
   красным под именем, общая (предел участников, приём закрыт) — над кнопками.
   Возраст, квоту и предел проверяет сервер — экран их не повторяет.
   У турнира с документами ✳ (09.12.2026, просьба владельца продукта) — два шага, как «Сформировать» расписания (общий
   `Stepper`): «Спортсмены» → «Далее» → «Документы» — строка на каждого выбранного, «Назад» и «Подать заявку»; отказ по
   спортсменам возвращает на первый шаг, где причины подписаны под именами.
   HeroUI + Tailwind. */

import {
  Button,
  Modal,
  useOverlayState,
} from "@heroui/react";
import { FilePlus } from "lucide-react";
import { useState } from "react";

import {
  ApplicationRefused,
  fetchApplicationCandidates,
  NO_SIDES,
  SidesBuilder,
  sidesOf,
  submitApplication,
  submitSides,
  DISCIPLINE_SIDES,
  useApplicationDocuments,
} from "@/entities/tournament";
import type { Discipline } from "@/shared/lib/side";
import { ModalSheet } from "@/shared/ui/ModalSheet";

import { ApplicationDocuments } from "./ApplicationDocuments";
import { AthletePicker, athleteDetails, FeeChip } from "./AthletePicker";
import { Stepper } from "@/shared/ui/Stepper";

export function ApplicationDialog({
  tournamentId,
  as,
  discipline = "singles",
  isDisabled,
  onSubmitted,
}: {
  tournamentId: string;
  /** Заявитель, от имени которого подаётся (`canApplyAs` турнира). */
  as: string;
  /** Разряд турнира ✳ 30.12.2026: у парного и командного заявляют пары и команды. */
  discipline?: Discipline;
  isDisabled?: boolean;
  onSubmitted: () => void;
}) {
  const state = useOverlayState({
    onOpenChange: (open) => {
      if (open) return;
      setSelected(new Map());
      setSides(NO_SIDES);
      setStep(0);
      setRefusal(null);
    },
  });
  const [tick, setTick] = useState(0);
  const [selected, setSelected] = useState<Map<string, string>>(new Map());
  const inSides = discipline !== "singles";
  const [sides, setSides] = useState(NO_SIDES);
  const ready = inSides ? sidesOf(discipline, sides) : null;
  const count = inSides ? (ready?.length ?? 0) : selected.size;
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [refusal, setRefusal] = useState<ApplicationRefused | Error | null>(
    null,
  );
  // Документы к заявке ✳ (09.12.2026): блок — если турнир их требует или они уже приложены.
  // Документ — у каждого спортсмена ✳ (09.12.2026): строка на выбранного; имя запоминается при выборе — выбранный
  // может уйти из списка после нового поиска.
  const docs = useApplicationDocuments(tournamentId, state.isOpen);
  const picked = inSides
    ? (ready ?? []).flatMap((s) => s.athletes.map((a) => ({ id: a.id, name: a.name })))
    : [...selected].map(([id, name]) => ({ id, name }));
  const showDocs =
    !!docs.data && (docs.data.required || docs.data.documents.length > 0);
  const onDocs = showDocs && step === 1;
  const docsMissing =
    !!docs.data?.required &&
    picked.some(
      (a) => !docs.data!.documents.some((d) => d.athlete.id === a.id),
    );

  const reasons = new Map(
    refusal instanceof ApplicationRefused
      ? refusal.errors
          .filter((e) => e.athleteId)
          .map((e) => [e.athleteId!, e.detail])
      : [],
  );
  // Общие причины — без спортсмена; нет ни одной по спортсменам — сам текст отказа.
  const common =
    refusal instanceof ApplicationRefused
      ? [
          ...refusal.errors.filter((e) => !e.athleteId).map((e) => e.detail),
          ...(reasons.size ? [] : [refusal.message]),
        ]
      : refusal
        ? [refusal.message]
        : [];

  async function submit() {
    setBusy(true);
    setRefusal(null);
    try {
      if (inSides) await submitSides(tournamentId, as, ready!.map((s) => ({ title: s.title, athleteIds: s.athletes.map((a) => a.id) })));
      else await submitApplication(tournamentId, as, [...selected.keys()]);
      onSubmitted();
      setTick((t) => t + 1);
      state.close();
    } catch (e) {
      setRefusal(e as Error);
      if (e instanceof ApplicationRefused && e.errors.some((x) => x.athleteId))
        setStep(0);
    } finally {
      setBusy(false);
    }
  }

  return (
    // Кнопка — внутри `Modal`: это его триггер.
    <Modal state={state}>
      <Button
        variant="primary"
        className="rounded-xl"
        isDisabled={isDisabled}
        data-testid="application-open"
      >
        <FilePlus size={16} /> Подать заявку
      </Button>
      <ModalSheet
        size="md"
        className="rounded-xl"
        testId="application-dialog"
        tall
      >
        <Modal.Header>
          <Modal.Heading className="text-lg font-semibold">
            Заявка на турнир
          </Modal.Heading>
        </Modal.Header>

        <Modal.Body className="flex flex-col gap-3">
          {showDocs && (
            <div className="mx-auto w-full max-w-xs pb-1">
              <Stepper
                steps={[DISCIPLINE_SIDES[discipline], "Документы"]}
                current={step}
                onPick={setStep}
                testId="application-steps"
              />
            </div>
          )}
          {onDocs ? (
            docs.data && (
              <ApplicationDocuments
                tournamentId={tournamentId}
                athletes={picked}
                docs={docs.data}
                onChanged={docs.reload}
              />
            )
          ) : inSides ? (
            <SidesBuilder
              discipline={discipline}
              value={sides}
              onChange={(v) => {
                setSides(v);
                setRefusal(null);
              }}
              find={(text) => fetchApplicationCandidates(tournamentId, as, text)}
              reloadKey={String(tick)}
              details={athleteDetails}
              extra={(a) => a.fee && <FeeChip fee={a.fee} year={a.feeYear} />}
              reasons={reasons}
            />
          ) : (
            <AthletePicker
              tournamentId={tournamentId}
              as={as}
              value={selected}
              onChange={(v) => {
                setSelected(v);
                setRefusal(null);
              }}
              reasons={reasons}
            />
          )}
          {common.map((text) => (
            <p
              key={text}
              className="text-[13px] text-red-600"
              data-testid="application-error"
            >
              {text}
            </p>
          ))}
        </Modal.Body>

        <Modal.Footer>
          {onDocs ? (
            <Button
              variant="tertiary"
              className="rounded-xl"
              onPress={() => setStep(0)}
              data-testid="application-back"
            >
              Назад
            </Button>
          ) : (
            <Button
              variant="tertiary"
              className="rounded-xl"
              onPress={state.close}
            >
              Отмена
            </Button>
          )}
          {showDocs && !onDocs ? (
            <Button
              variant="primary"
              className="rounded-xl"
              isDisabled={count === 0}
              onPress={() => setStep(1)}
              data-testid="application-next"
            >
              Далее
            </Button>
          ) : (
            <Button
              variant="primary"
              className="rounded-xl"
              isDisabled={count === 0 || busy || docsMissing}
              onPress={() => void submit()}
              data-testid="application-submit"
            >
              Подать заявку{count ? " (" + count + ")" : ""}
            </Button>
          )}
        </Modal.Footer>
      </ModalSheet>
    </Modal>
  );
}
