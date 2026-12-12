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
  Chip,
  Description,
  Label,
  ListBox,
  Modal,
  SearchField,
  Spinner,
  useOverlayState,
} from "@heroui/react";
import { FilePlus } from "lucide-react";
import { useEffect, useState } from "react";

import { num2 } from "@/entities/rating/lib/format";
import {
  ApplicationRefused,
  fetchApplicationCandidates,
  submitApplication,
  useApplicationDocuments,
  type ApplicationAthlete,
} from "@/entities/tournament";
import { ModalSheet } from "@/shared/ui/ModalSheet";

import { ApplicationDocuments } from "./ApplicationDocuments";
import { PersonAvatar } from "@/shared/ui/PersonAvatar";
import { Stepper } from "@/shared/ui/Stepper";

/** Выдача с задержкой: запрос — когда ввод замер, а не на каждую букву. */
function useCandidates(
  tournamentId: string,
  as: string,
  q: string,
  open: boolean,
  tick: number,
) {
  const [state, setState] = useState<{
    key: string;
    list: ApplicationAthlete[];
    error: string | null;
  } | null>(null);
  const key = JSON.stringify([q, tick]);

  useEffect(() => {
    if (!open) return;
    let live = true;
    const timer = setTimeout(() => {
      fetchApplicationCandidates(tournamentId, as, q)
        .then((list) => live && setState({ key, list, error: null }))
        .catch(
          (e: Error) => live && setState({ key, list: [], error: e.message }),
        );
    }, 250);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [tournamentId, as, q, open, key]);

  return { list: state?.list ?? null, error: state?.error ?? null };
}

/** «2010 · Алматы · 12,40» — по чему тренер узнаёт своего. */
const details = (a: ApplicationAthlete) =>
  [a.birthYear, a.region, a.rating === null ? null : num2(a.rating)]
    .filter((x) => x !== null && x !== "")
    .join(" · ");

/** Взнос года у кандидата ✳ (09.12.2026, TZ §9.2): тренер видит, кого заявка не пропустит, до подачи. */
const FEE: Record<'paid' | 'review' | 'unpaid', { label: string; color: 'success' | 'warning' | 'danger' }> = {
  paid: { label: 'Взнос оплачен', color: 'success' },
  review: { label: 'Взнос на проверке', color: 'warning' },
  unpaid: { label: 'Взнос не оплачен', color: 'danger' },
};
function FeeChip({ fee, year }: { fee: 'paid' | 'review' | 'unpaid'; year?: number }) {
  return (
    <Chip size="sm" variant="soft" color={FEE[fee].color} className="mt-0.5 w-fit" data-testid="application-fee" data-fee={fee}>
      {FEE[fee].label}{year ? ' · ' + year : ''}
    </Chip>
  );
}

export function ApplicationDialog({
  tournamentId,
  as,
  isDisabled,
  onSubmitted,
}: {
  tournamentId: string;
  /** Заявитель, от имени которого подаётся (`canApplyAs` турнира). */
  as: string;
  isDisabled?: boolean;
  onSubmitted: () => void;
}) {
  const state = useOverlayState({
    onOpenChange: (open) => {
      if (open) return;
      setQ("");
      setSelected(new Set());
      setStep(0);
      setRefusal(null);
    },
  });
  const [q, setQ] = useState("");
  const [tick, setTick] = useState(0);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [names, setNames] = useState<Map<string, string>>(new Map());
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [refusal, setRefusal] = useState<ApplicationRefused | Error | null>(
    null,
  );
  const found = useCandidates(tournamentId, as, q, state.isOpen, tick);
  // Документы к заявке ✳ (09.12.2026): блок — если турнир их требует или они уже приложены.
  // Документ — у каждого спортсмена ✳ (09.12.2026): строка на выбранного; имя запоминается при выборе — выбранный
  // может уйти из списка после нового поиска.
  const docs = useApplicationDocuments(tournamentId, state.isOpen);
  const picked = [...selected].map((id) => ({ id, name: names.get(id) ?? "" }));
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
      await submitApplication(tournamentId, as, [...selected]);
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
        <Modal.CloseTrigger aria-label="Закрыть" />
        <Modal.Header>
          <Modal.Heading className="text-lg font-semibold">
            Заявка на турнир
          </Modal.Heading>
        </Modal.Header>

        <Modal.Body className="flex flex-col gap-3">
          {showDocs && (
            <div className="mx-auto w-full max-w-xs pb-1">
              <Stepper
                steps={["Спортсмены", "Документы"]}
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
          ) : (
            <>
              <SearchField
                aria-label="Поиск спортсменов"
                value={q}
                onChange={setQ}
                autoFocus
              >
                <SearchField.Group className="rounded-xl">
                  <SearchField.SearchIcon />
                  <SearchField.Input
                    placeholder="Фамилия или имя"
                    data-testid="application-search"
                  />
                  <SearchField.ClearButton />
                </SearchField.Group>
              </SearchField>
              <div className="h-72 overflow-y-auto max-md:h-auto max-md:min-h-0 max-md:flex-1">
                {found.error ? (
                  <p className="py-6 text-center text-[13px] text-red-600">
                    {found.error}
                  </p>
                ) : !found.list ? (
                  <Spinner className="mx-auto my-6 block" />
                ) : (
                  <ListBox
                    aria-label="Спортсмены"
                    selectionMode="multiple"
                    selectedKeys={selected}
                    onSelectionChange={(keys) => {
                      setSelected(
                        new Set(
                          [...(keys as Set<string | number>)].map(String),
                        ),
                      );
                      setNames(
                        (m) =>
                          new Map([
                            ...m,
                            ...(found.list ?? []).map(
                              (a) => [a.id, a.name] as [string, string],
                            ),
                          ]),
                      );
                      setRefusal(null);
                    }}
                    renderEmptyState={() => (
                      <p
                        className="py-6 text-center text-[13px] text-neutral-500"
                        data-testid="application-empty"
                      >
                        Никого не найдено
                      </p>
                    )}
                  >
                    {found.list.map((a) => (
                      <ListBox.Item
                        key={a.id}
                        id={a.id}
                        textValue={a.name}
                        className="gap-3 rounded-xl data-[selected=true]:bg-brand-50 data-[selected=true]:text-brand-900"
                        data-testid="application-candidate"
                        data-name={a.name}
                        data-refused={reasons.has(a.id) || undefined}
                      >
                        <PersonAvatar
                          name={a.name}
                          src={a.avatar}
                          id={a.id}
                          sex={a.sex}
                          size="md"
                        />
                        <div className="flex min-w-0 flex-1 flex-col">
                          <Label>{a.name}</Label>
                          <Description>{details(a)}</Description>
                          {a.fee && <FeeChip fee={a.fee} year={a.feeYear} />}
                          {reasons.has(a.id) && (
                            <span
                              className="text-[12px] text-red-600"
                              data-testid="application-reason"
                            >
                              {reasons.get(a.id)}
                            </span>
                          )}
                        </div>
                        <ListBox.ItemIndicator />
                      </ListBox.Item>
                    ))}
                  </ListBox>
                )}
              </div>
            </>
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
              isDisabled={selected.size === 0}
              onPress={() => setStep(1)}
              data-testid="application-next"
            >
              Далее
            </Button>
          ) : (
            <Button
              variant="primary"
              className="rounded-xl"
              isDisabled={selected.size === 0 || busy || docsMissing}
              onPress={() => void submit()}
              data-testid="application-submit"
            >
              Подать заявку{selected.size ? " (" + selected.size + ")" : ""}
            </Button>
          )}
        </Modal.Footer>
      </ModalSheet>
    </Modal>
  );
}
