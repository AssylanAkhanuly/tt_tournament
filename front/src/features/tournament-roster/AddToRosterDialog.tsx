'use client';

/* «Добавить» в разделе турнира ✳ (28.10.2026): спортсмены или судья — из
   существующих учёток. HeroUI + Tailwind.

   Шаги ✳ (решение владельца продукта): сверху — трекер шагов, действие — кнопкой
   в подвале окна, а не у каждой строки.
   - Спортсмены — один шаг: отмечаем в выдаче одного или нескольких и
     «Добавить (N)».
   - Судьи — два шага: «Выбор» (сколько нужно сразу ✳ 31.12.2026, просьба владельца
     продукта) → «Далее» → «Должность»: у каждого своя, сначала — судья стола; главный
     судья, заместитель, главный секретарь, врач — по одному на турнир (занятые и уже
     отданные соседу недоступны и подписаны, кем заняты).
   Править состав может председатель ГСК и администратор федерации — остальным
   сервер ответит 403. */

import { Avatar, Button, Description, Label, ListBox, Modal, SearchField, Spinner, useOverlayState } from '@heroui/react';
import { UserPlus } from 'lucide-react';
import { useEffect, useState } from 'react';

import {
  REFEREE_POSITIONS,
  addToRoster,
  fetchCandidates,
  type RefereePosition,
  type RosterCandidate,
  type RosterRole,
} from '@/entities/tournament';
import { ModalSheet } from '@/shared/ui/ModalSheet';
import { PersonAvatar } from '@/shared/ui/PersonAvatar';
import { Picker } from '@/shared/ui/Picker';
import { Stepper } from '@/shared/ui/Stepper';


const TITLE: Record<RosterRole, string> = { player: 'Добавить спортсменов', referee: 'Добавить судей' };

/** Выдача поиска с задержкой: запрос — когда ввод замер, а не на каждую букву. */
function useCandidates(tournamentId: string, role: RosterRole, q: string, open: boolean, tick: number) {
  const [state, setState] = useState<{ key: string; list: RosterCandidate[]; error: string | null } | null>(null);
  const key = JSON.stringify([q, tick]);

  useEffect(() => {
    if (!open) return;
    let live = true;
    const timer = setTimeout(() => {
      fetchCandidates(tournamentId, role, q)
        .then((list) => live && setState({ key, list, error: null }))
        .catch((e: Error) => live && setState({ key, list: [], error: e.message }));
    }, 250);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [tournamentId, role, q, open, key]);

  return { list: state?.list ?? null, error: state?.error ?? null };
}

export function AddToRosterDialog({
  tournamentId,
  role,
  taken = [],
  onAdded,
}: {
  tournamentId: string;
  role: RosterRole;
  /** Занятые должности судей турнира — чтобы не предлагать их второй раз. */
  taken?: { position: RefereePosition; name: string }[];
  /** Добавили — таблица раздела перечитывается. */
  onAdded: () => void;
}) {
  const referee = role === 'referee';
  const steps = referee ? ['Выбор', 'Должность'] : ['Выбор'];

  const state = useOverlayState({
    onOpenChange: (open) => {
      if (open) return;
      // Закрыли — следующий раз с чистого листа.
      setStep(0);
      setQ('');
      setSelected(new Set());
      setPositions({});
      setError(null);
    },
  });
  const [step, setStep] = useState(0);
  const [q, setQ] = useState('');
  const [tick, setTick] = useState(0);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [positions, setPositions] = useState<Record<string, RefereePosition>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const found = useCandidates(tournamentId, role, q, state.isOpen, tick);
  // Отмеченные помним целиком: поиск может увести их из выдачи.
  const [picked, setPicked] = useState<Map<string, RosterCandidate>>(new Map());


  const positionOf = (id: string): RefereePosition => positions[id] ?? 'referee';
  /** Должности для человека: единственные, занятые в турнире или отданные соседу по списку, — недоступны. */
  const positionsFor = (id: string) =>
    REFEREE_POSITIONS.map((p) => {
      const other = [...selected].find((o) => o !== id && positionOf(o) === p.id);
      const by = p.single ? (taken.find((t) => t.position === p.id)?.name ?? (other && picked.get(other)?.name)) : undefined;
      return { id: p.id, label: by ? `${p.label} — занято: ${by}` : p.label, isDisabled: !!by };
    });

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      // Добавленные уходят из окна сразу: отказ на третьем не заставит добавлять первых двух заново.
      for (const id of selected) {
        await addToRoster(tournamentId, role, id, referee ? positionOf(id) : undefined);
        setSelected((now) => new Set([...now].filter((o) => o !== id)));
      }
      onAdded();
      setTick((t) => t + 1);
      state.close();
    } catch (e) {
      setError((e as Error).message);
      onAdded(); // часть могла добавиться
    } finally {
      setBusy(false);
    }
  }

  return (
    // Кнопка — внутри `Modal`: это его триггер.
    <Modal state={state}>
      <Button variant="primary" size="sm" className="rounded-xl" data-testid={`roster-add-${role}`}>
        <UserPlus size={16} /> Добавить
      </Button>
      <ModalSheet size="md" className="rounded-xl" testId="roster-dialog" tall>
            <Modal.Header>
              <Modal.Heading className="text-lg font-semibold">{TITLE[role]}</Modal.Heading>
            </Modal.Header>

            <Modal.Body className="flex flex-col gap-3 pt-3">
              {steps.length > 1 && (
                <div className="mx-auto mb-2 w-full max-w-56 shrink-0">
                  <Stepper steps={steps} current={step} onPick={setStep} testId="roster-steps" />
                </div>
              )}
              {step === 0 ? (
                <>
                  <SearchField aria-label="Поиск учёток" value={q} onChange={setQ} autoFocus>
                    <SearchField.Group className="rounded-xl">
                      <SearchField.SearchIcon />
                      <SearchField.Input placeholder="Имя, почта или телефон" data-testid="roster-search" />
                      <SearchField.ClearButton />
                    </SearchField.Group>
                  </SearchField>
                  {/* Выдача ограничена по высоте и прокручивается сама — окно не растёт.
                      На телефоне панель — 90 % экрана, выдача занимает всё под поиском. */}
                  <div className="h-72 overflow-y-auto max-md:h-auto max-md:min-h-0 max-md:flex-1">
                    {found.error ? (
                      <p className="py-6 text-center text-[13px] text-red-600">{found.error}</p>
                    ) : !found.list ? (
                      <Spinner className="mx-auto my-6 block" />
                    ) : (
                      <ListBox
                        aria-label="Учётки"
                        selectionMode="multiple"
                        selectedKeys={selected}
                        onSelectionChange={(keys) => {
                          const next = new Set([...(keys as Set<string | number>)].map(String));
                          setSelected(next);
                          setPicked((m) => {
                            const copy = new Map(m);
                            for (const c of found.list ?? []) if (next.has(c.id)) copy.set(c.id, c);
                            return copy;
                          });
                        }}
                        renderEmptyState={() => (
                          <p className="py-6 text-center text-[13px] text-neutral-500" data-testid="roster-empty">
                            Никого не найдено
                          </p>
                        )}
                      >
                        {found.list.map((c) => (
                          <ListBox.Item
                            key={c.id}
                            id={c.id}
                            textValue={c.name}
                            // Отмеченная строка подсвечена, а не только с галочкой справа.
                            className="rounded-xl data-[selected=true]:bg-brand-50 data-[selected=true]:text-brand-900"
                            data-testid="roster-candidate"
                            data-name={c.name}
                          >
                            <Avatar size="sm">
                              <Avatar.Fallback>{c.name.slice(0, 1)}</Avatar.Fallback>
                            </Avatar>
                            <span className="min-w-0 flex-1 leading-tight">
                              <Label className="block truncate text-[13px] font-medium">{c.name}</Label>
                              {c.email && <Description className="block truncate text-[12px]">{c.email}</Description>}
                            </span>
                            <ListBox.ItemIndicator />
                          </ListBox.Item>
                        ))}
                      </ListBox>
                    )}
                  </div>
                </>
              ) : (
                <ul className="m-0 flex list-none flex-col p-0" data-testid="roster-positions">
                  {[...selected].map((id) => {
                    const c = picked.get(id)!;
                    return (
                      <li key={id} className="flex items-center gap-3 border-b border-sky-950/10 py-2.5 last:border-0 max-md:flex-wrap" data-testid="roster-position-row" data-name={c.name}>
                        <PersonAvatar name={c.name} src={c.avatar} id={c.id} sex={c.sex} />
                        <span className="min-w-0 flex-1 truncate text-[0.875rem] font-medium">{c.name}</span>
                        <Picker
                          label={'Должность: ' + c.name}
                          value={positionOf(id)}
                          options={positionsFor(id)}
                          onChange={(v) => setPositions((m) => ({ ...m, [id]: v as RefereePosition }))}
                          isDisabled={busy}
                          className="w-64 min-w-0 shrink-0 max-md:w-full"
                          testId="roster-position"
                        />
                      </li>
                    );
                  })}
                </ul>
              )}

              {error && (
                <p className="text-[13px] text-red-600" data-testid="roster-error">
                  {error}
                </p>
              )}
            </Modal.Body>

            <Modal.Footer>
              {step > 0 && (
                <Button variant="tertiary" className="rounded-xl" onPress={() => setStep(step - 1)}>
                  Назад
                </Button>
              )}
              {referee && step === 0 ? (
                <Button
                  variant="primary"
                  className="rounded-xl"
                  isDisabled={selected.size === 0}
                  onPress={() => setStep(1)}
                  data-testid="roster-next"
                >
                  {selected.size <= 1 ? 'Далее' : `Далее (${selected.size})`}
                </Button>
              ) : (
                <Button
                  variant="primary"
                  className="rounded-xl"
                  isDisabled={selected.size === 0 || busy}
                  onPress={() => void submit()}
                  data-testid="roster-submit"
                >
                  {selected.size <= 1 ? 'Добавить' : `Добавить (${selected.size})`}
                </Button>
              )}
            </Modal.Footer>
          </ModalSheet>
    </Modal>
  );
}
