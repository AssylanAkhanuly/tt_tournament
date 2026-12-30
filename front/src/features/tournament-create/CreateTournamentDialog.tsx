'use client';

/* «Новый турнир» в кабинетах администратора и председателя ГСК ✳ (28.10.2026). HeroUI + Tailwind.

   ✳ 30.12.2026 (просьбы владельца продукта) — по шагам: «Вид» — карточками со снимком (`ChoiceCards`, как «Заявить
   команду»), «Название» — одно поле. Дат, формата и размера группы здесь больше нет: даты — в «Сведениях», систему
   спрашивает «Расписание». Турнир заводится без даты, в «Месяце» такого не видно, поэтому открывший ведёт сразу на
   страницу турнира (`onCreated({tournamentId})`).

   «Разряд» ✳ (30.12.2026, просьба владельца продукта) — шаг между ними: одиночный, парный, командный; потом не меняется.
   У Лиги его нет — она командная всегда.

   Вид соревнования ✳ (19.11.2026, ADMISSION.md) засевает условия допуска (кто подаёт заявку, квота региона) и значок
   турнира. Список видов — с сервера (`useTemplates`); «Турнир» — без вида, спортсмен записывается сам.

   «Евразийская лига» ✳ (19.11.2026, решение владельца продукта: Лига — в календаре, как турниры) — тоже вид, но заводит
   не турнир, а **сезон Лиги** (LEAGUE.md «Сезон») одним названием; год и регистрация — в «Настройках» сезона.
   Открывший ведёт на его страницу (`onCreated({seasonId})`). Сервер командный вид в список не отдаёт (турнира такого
   вида не бывает), карточку добавляет диалог, когда открывший просит (`withLeague`). */

import { Button, Input, Label, Modal, TextField, useOverlayState } from '@heroui/react';
import { Plus } from 'lucide-react';
import { useState, type FormEvent } from 'react';

import { createSeason } from '@/entities/league';
import { CATEGORY_LABEL, createTournament, DISCIPLINE_LABEL, useTemplates, type TournamentCategory } from '@/entities/tournament';
import { DISCIPLINES, type Discipline } from '@/shared/lib/side';
import { ChoiceCards } from '@/shared/ui/ChoiceCards';
import { Loading } from '@/shared/ui/Loading';
import { ModalSheet } from '@/shared/ui/ModalSheet';
import { Stepper } from '@/shared/ui/Stepper';

// «Турнир» — без вида соревнования.
const NO_KIND = 'none';
// Вид «Евразийская лига» — код шаблона сервера.
const LEAGUE = 'eurasian_league';



// Снимки федерации, те же, что на сайте.
const PLAIN_PHOTO = '/landing/more/competitions.webp';
const PHOTO: Record<TournamentCategory, string> = {
  main: '/landing/copy/medals.webp',
  open: '/landing/copy/court.webp',
  league: '/landing/more/teams.webp',
};

const DISCIPLINE_PHOTO: Record<Discipline, string> = {
  singles: '/landing/page/rally.webp',
  doubles: '/landing/page/competitions.webp',
  team: '/landing/copy/arena.webp',
};

type Created = { seasonId?: string; tournamentId?: string };

type Props = {
  /** Заведено: id сезона Лиги или турнира — открывший ведёт на его страницу. */
  onCreated: (created: Created) => void;
  /** Предлагать «Евразийскую лигу» — заводит сезон Лиги. */
  withLeague?: boolean;
};

export function CreateTournamentDialog({ onCreated, withLeague = false }: Props) {
  const state = useOverlayState();
  return (
    // Кнопка — внутри `Modal`: это его триггер (DialogTrigger). Снаружи, с
    // открытием через состояние, react-aria ругается «PressResponder without a
    // pressable child».
    <Modal state={state}>
      {/* Круглая кнопка «+» в правом нижнем углу области — на телефоне ✳ (03.11.2026, решение владельца продукта: в
          шапке месяца ей не хватало места) и ✳ (08.12.2026, просьба владельца продукта) на десктопе: только значок,
          подпись — в `aria-label`. Родитель области — `relative`. На телефоне — над панелью вкладок:
          под ней кнопка не нажималась ✳ 30.12.2026. */}
      <Button
        isIconOnly
        variant="primary"
        aria-label="Новый турнир"
        className="absolute right-6 bottom-6 z-20 size-14 rounded-full shadow-lg max-md:right-4 max-md:bottom-[calc(92px+env(safe-area-inset-bottom))]"
        data-testid="tournament-create-open"
      >
        <Plus size={24} />
      </Button>
      <ModalSheet size="lg" className="rounded-xl sm:max-w-[min(64rem,calc(100vw-2rem))]" testId="tournament-create">
        {/* Внутри окна: закрыли — выбранное забыто. */}
        <CreateSteps
          withLeague={withLeague}
          onClose={state.close}
          onCreated={(created) => {
            state.close();
            onCreated(created);
          }}
        />
      </ModalSheet>
    </Modal>
  );
}

function CreateSteps({ withLeague, onClose, onCreated }: { withLeague: boolean; onClose: () => void; onCreated: (created: Created) => void }) {
  const templates = useTemplates();
  const [step, setStep] = useState(0);
  const [kind, setKind] = useState<string | null>(null);
  const [discipline, setDiscipline] = useState<Discipline | null>(null);
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const steps = kind === LEAGUE ? ['Вид', 'Название'] : ['Вид', 'Разряд', 'Название'];
  const at = steps[step];
  const ready = at === 'Вид' ? kind !== null : at === 'Разряд' ? discipline !== null : name.trim() !== '';

  function go(i: number) {
    setError(null);
    setStep(i);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!ready || busy) return;
    if (step < steps.length - 1) return go(step + 1);
    setBusy(true);
    setError(null);
    try {
      if (kind === LEAGUE) onCreated({ seasonId: (await createSeason(name.trim())).id });
      else onCreated({ tournamentId: (await createTournament({ name, template: kind === NO_KIND ? '' : kind!, discipline: discipline! })).id });
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <>
      <Modal.Header>
        <Modal.Heading className="text-lg font-semibold">Новый турнир</Modal.Heading>
      </Modal.Header>
      <form onSubmit={submit}>
        <Modal.Body className="flex flex-col gap-6 pt-3 sm:flex-[1_1_29rem]">
          <div className="mx-auto w-full max-w-80 shrink-0">
            <Stepper steps={steps} current={step} onPick={go} testId="tournament-create-steps" />
          </div>
          {at === 'Вид' &&
            (templates.data || templates.error ? (
              <ChoiceCards
                label="Вид соревнования"
                value={kind}
                options={[
                  { id: NO_KIND, label: 'Турнир', photo: PLAIN_PHOTO },
                  ...(templates.data ?? []).map((t) => ({ id: t.code, label: t.name, photo: PHOTO[t.category] })),
                  ...(withLeague ? [{ id: LEAGUE, label: CATEGORY_LABEL.league, photo: PHOTO.league }] : []),
                ]}
                onPick={setKind}
                testId="tournament-kind"
              />
            ) : (
              <Loading />
            ))}
          {at === 'Разряд' && (
            <ChoiceCards
              label="Разряд"
              value={discipline}
              options={DISCIPLINES.map((d) => ({ id: d, label: DISCIPLINE_LABEL[d], photo: DISCIPLINE_PHOTO[d] }))}
              onPick={(d) => setDiscipline(d as Discipline)}
              testId="tournament-discipline"
            />
          )}
          {at === 'Название' && (
            <TextField isRequired value={name} onChange={setName} autoFocus>
              <Label>Название</Label>
              <Input className="rounded-xl" />
            </TextField>
          )}
          {(error ?? (step === 0 ? templates.error : null)) && (
            <p role="alert" className="m-0 text-[13px] text-red-600" data-testid="tournament-create-error">
              {error ?? templates.error}
            </p>
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button variant="tertiary" className="rounded-xl" onPress={step ? () => go(step - 1) : onClose} data-testid="tournament-create-back">
            {step ? 'Назад' : 'Отмена'}
          </Button>
          <Button type="submit" variant="primary" className="rounded-xl" isDisabled={!ready || busy} data-testid="tournament-create-next">
            {at === 'Название' ? 'Завести' : 'Далее'}
          </Button>
        </Modal.Footer>
      </form>
    </>
  );
}
