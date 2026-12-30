'use client';

/* «Настройки» раздела турнира ✳ (29.10.2026, решение владельца продукта) — у
   председателя ГСК и администратора в разделах «Судьи» и «Спортсмены» (`of`:
   чей приём). Кнопка-значок в правом верхнем углу страницы открывает окно ✳ (07.12.2026, просьба владельца
   продукта; до того — панель справа, `Drawer`): заголовок отделён чертой, настройки — строками «подпись слева, поле справа». Первая —
   «Приём заявок» (судей или игроков); у открытого приёма строкой ниже —
   необязательный срок «до» (включительно; по нему приём закрывается сам; без
   срока — открыт, пока не выключат). У судей заявку решает председатель, игрок
   при открытом приёме записывается сам.

   Правки — черновик: на сервер уходят разом по «Сохранить» в подвале,
   «Отменить» возвращает сохранённое; обе кнопки неактивны, пока ничего не
   изменено. Панель открывается всегда с сохранённым. HeroUI + Tailwind.

   У игроков ниже — условия допуска ✳ (19.11.2026, `AdmissionFields`): тот же
   черновик и та же «Сохранить»; на сервер уходит только изменённое. */

import {
  Button,
  Calendar,
  DateField,
  DatePicker,
  Modal,
  I18nProvider,
  Label,
  Switch,
  useOverlayState,
} from '@heroui/react';
import { parseDate, type CalendarDate } from '@internationalized/date';
import { Settings } from 'lucide-react';
import { useState } from 'react';

import {
  BRIGADE_POSITIONS,
  REFEREE_POSITIONS,
  setBrigadeRecruitment,
  setNoTableReferees,
  setRecruitment,
  type BrigadeRecruitment,
  updateAdmission,
  type Admission,
  type Recruitment,
  type RecruitmentOf,
  type TournamentSummary,
} from '@/entities/tournament';

import type { Discipline } from '@/shared/lib/side';

import { AdmissionFields } from './AdmissionFields';
import { ModalSheet } from '@/shared/ui/ModalSheet';

/** Кнопка «Настройки». Отдельно — чтобы экран показал её сразу, неактивной,
 *  пока турнир грузится, и полоса над таблицей не прыгала. */
export function SettingsButton({ isDisabled }: { isDisabled?: boolean }) {
  // Только значок ✳ (07.12.2026, просьба владельца продукта); подпись — для читалки (`aria-label`).
  return (
    <Button isIconOnly variant="outline" size="sm" className="rounded-xl" isDisabled={isDisabled} aria-label="Настройки" data-testid="tournament-settings">
      <Settings size={16} />
    </Button>
  );
}

type Intake = { open: boolean; until: CalendarDate | null };
type Brigade = { positions: string[]; until: CalendarDate | null };
type Draft = Intake & { admission: Admission | null; brigade: Brigade | null; noTable: boolean };

const intakeOf = (r: Recruitment): Intake => ({ open: r.open, until: r.until ? parseDate(r.until) : null });
const draftOf = (r: Recruitment, a: Admission | null, brigade: BrigadeRecruitment | null, noTable: boolean): Draft => ({
  ...intakeOf(r),
  admission: a,
  brigade: brigade ? { positions: [...brigade.positions], until: brigade.until ? parseDate(brigade.until) : null } : null,
  noTable,
});
const sameIntake = (a: Intake | null, b: Intake | null) => a?.open === b?.open && String(a?.until) === String(b?.until);
const sameBrigade = (a: Brigade | null, b: Brigade | null) =>
  [...(a?.positions ?? [])].sort().join() === [...(b?.positions ?? [])].sort().join() && String(a?.until) === String(b?.until);
const positionLabel = (id: string) => REFEREE_POSITIONS.find((p) => p.id === id)?.label ?? id;

/** Строка приёма: переключатель и, у открытого, необязательный срок «до» с «Без срока». */
function IntakeRow({ label, value, onChange, testId, isDisabled = false, untilOnly = false }: { label: string; value: Intake; onChange: (v: Intake) => void; testId: string; isDisabled?: boolean; untilOnly?: boolean }) {
  return (
    <>
      {!untilOnly && <Switch isSelected={value.open && !isDisabled} isDisabled={isDisabled} onChange={(open) => onChange({ ...value, open })} className="w-full" data-testid={testId + '-switch'}>
        <Switch.Content className="w-full justify-between">
          <Label className="text-[14px] font-medium">{label}</Label>
          <Switch.Control>
            <Switch.Thumb />
          </Switch.Control>
        </Switch.Content>
      </Switch>}
      {/* Срок — только у открытого приёма: у закрытого ему нечего ограничивать. */}
      {value.open && !isDisabled && (
        <I18nProvider locale="ru-RU">
          <DatePicker
            value={value.until}
            onChange={(v) => onChange({ ...value, until: v as CalendarDate | null })}
            className="flex flex-row items-center justify-between gap-3"
          >
            <Label className="text-[14px] font-medium">Срок, до</Label>
            <DateField.Group className="w-44 rounded-xl" data-testid={testId + '-until'}>
              <DateField.Input>{(segment) => <DateField.Segment segment={segment} />}</DateField.Input>
              <DateField.Suffix>
                <DatePicker.Trigger aria-label="Выбрать дату">
                  <DatePicker.TriggerIndicator />
                </DatePicker.Trigger>
              </DateField.Suffix>
            </DateField.Group>
            <DatePicker.Popover className="rounded-xl">
              <Calendar aria-label="Срок приёма">
                <Calendar.Header>
                  <Calendar.Heading />
                  <Calendar.NavButton slot="previous" />
                  <Calendar.NavButton slot="next" />
                </Calendar.Header>
                <Calendar.Grid>
                  <Calendar.GridHeader>{(d) => <Calendar.HeaderCell>{d}</Calendar.HeaderCell>}</Calendar.GridHeader>
                  <Calendar.GridBody>{(date) => <Calendar.Cell date={date} />}</Calendar.GridBody>
                </Calendar.Grid>
              </Calendar>
            </DatePicker.Popover>
          </DatePicker>
        </I18nProvider>
      )}
      {value.open && !isDisabled && value.until && (
        <Button variant="ghost" size="sm" className="w-fit self-end rounded-xl" onPress={() => onChange({ ...value, until: null })} data-testid={testId + '-until-clear'}>
          Без срока
        </Button>
      )}
    </>
  );
}

const sameAdmission = (a: Admission | null, b: Admission | null) => JSON.stringify(a) === JSON.stringify(b);

export function RecruitmentSettings({
  tournamentId,
  of,
  discipline = 'singles',
  recruitment,
  admission = null,
  admissionLocked = false,
  brigade = null,
  noTableReferees = false,
  onChanged,
}: {
  tournamentId: string;
  /** Чей приём заявок правится. */
  of: RecruitmentOf;
  /** Разряд — от него «Смешанный» в поле «Пол» ✳ 30.12.2026. */
  discipline?: Discipline;
  recruitment: Recruitment;
  /** Условия допуска турнира — только у игроков; нет — раздела нет. */
  admission?: Admission | null;
  admissionLocked?: boolean;
  /** Приём на должности бригады ✳ (07.12.2026) — только у судей; нет — раздела нет. */
  brigade?: BrigadeRecruitment | null;
  /** «Без судей стола» ✳ (07.12.2026) — только у судей. */
  noTableReferees?: boolean;
  onChanged: (t: TournamentSummary) => void;
}) {
  const referees = of === 'referees';
  const saved = draftOf(recruitment, admission, brigade, noTableReferees);
  const [draft, setDraft] = useState<Draft>(saved);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Открылась панель — черновик с сохранённого: прошлые неотправленные правки не тянутся.
  const state = useOverlayState({
    onOpenChange: (isOpen) => {
      if (isOpen) {
        setDraft(draftOf(recruitment, admission, brigade, noTableReferees));
        setError(null);
      }
    },
  });

  const recruitmentChanged = !sameIntake(draft, saved);
  const admissionChanged = !sameAdmission(draft.admission, saved.admission);
  const brigadeChanged = !sameBrigade(draft.brigade, saved.brigade);
  const noTableChanged = draft.noTable !== saved.noTable;
  const changed = recruitmentChanged || admissionChanged || brigadeChanged || noTableChanged;

  async function save() {
    setBusy(true);
    setError(null);
    try {
      let latest: TournamentSummary | null = null;
      if (recruitmentChanged)
        latest = await setRecruitment(tournamentId, of, { open: draft.open, until: draft.until?.toString() ?? null });
      if (admissionChanged && draft.admission) latest = await updateAdmission(tournamentId, draft.admission);
      if (brigadeChanged && draft.brigade) latest = await setBrigadeRecruitment(tournamentId, { positions: draft.brigade.positions, until: draft.brigade.until?.toString() ?? null });
      if (noTableChanged) latest = await setNoTableReferees(tournamentId, draft.noTable);
      if (latest) onChanged(latest);
      state.close();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal state={state}>
      <SettingsButton />
      <ModalSheet size="md" testId="tournament-settings-drawer">
            {/* Черта под заголовком — заголовок отделён от настроек. */}
            <Modal.Header className="border-b border-neutral-200 pb-4">
              <Modal.Heading className="text-lg font-semibold">Настройки</Modal.Heading>
            </Modal.Header>
            <Modal.Body className="pt-5">
              <section className="flex flex-col gap-4" data-testid="recruitment-settings">
                {/* Настройки судей ✳ (07.12.2026, решение владельца продукта): без судей стола — счёт вносит главный судья
                    или секретарь; приём заявок судей стола и остальных должностей — раздельно. */}
                {referees && (
                  <Switch isSelected={draft.noTable} onChange={(noTable) => setDraft((d) => ({ ...d, noTable }))} className="w-full" data-testid="no-table-referees">
                    <Switch.Content className="w-full justify-between">
                      <Label className="text-[14px] font-medium">Без судей стола</Label>
                      <Switch.Control>
                        <Switch.Thumb />
                      </Switch.Control>
                    </Switch.Content>
                  </Switch>
                )}
                {/* Без судей стола их приём неактивен (серым), а не исчезает ✳ (07.12.2026, просьба владельца продукта). */}
                <IntakeRow
                  label={referees ? 'Приём заявок судей стола' : 'Приём заявок'}
                  value={draft}
                  onChange={(v) => setDraft((d) => ({ ...d, ...v }))}
                  isDisabled={referees && draft.noTable}
                  testId="recruitment"
                />
                {/* Должности бригады — каждая своим переключателем, срок общий ✳ (07.12.2026). */}
                {draft.brigade && (
                  <>
                    {BRIGADE_POSITIONS.map((id) => (
                      <Switch
                        key={id}
                        isSelected={draft.brigade!.positions.includes(id)}
                        onChange={(on) =>
                          setDraft((d) => ({
                            ...d,
                            brigade: { ...d.brigade!, positions: on ? [...d.brigade!.positions, id] : d.brigade!.positions.filter((p) => p !== id) },
                          }))
                        }
                        className="w-full"
                        data-testid={'brigade-switch-' + id}
                      >
                        <Switch.Content className="w-full justify-between">
                          <Label className="text-[14px] font-medium">{positionLabel(id)}</Label>
                          <Switch.Control>
                            <Switch.Thumb />
                          </Switch.Control>
                        </Switch.Content>
                      </Switch>
                    ))}
                    {draft.brigade.positions.length > 0 && (
                      <IntakeRow
                        label=""
                        value={{ open: true, until: draft.brigade.until }}
                        onChange={(v) => setDraft((d) => ({ ...d, brigade: { ...d.brigade!, until: v.until } }))}
                        testId="brigade-recruitment"
                        untilOnly
                      />
                    )}
                  </>
                )}
                {draft.admission && (
                  <AdmissionFields
                    discipline={discipline}
                    value={draft.admission}
                    locked={admissionLocked}
                    onChange={(a) => setDraft((d) => ({ ...d, admission: a }))}
                  />
                )}
                {error && (
                  <p className="text-[13px] text-red-600" data-testid="recruitment-error">
                    {error}
                  </p>
                )}
              </section>
            </Modal.Body>
            <Modal.Footer className="flex justify-end gap-2">
              <Button
                variant="tertiary"
                className="rounded-xl"
                isDisabled={!changed || busy}
                onPress={() => setDraft(saved)}
                data-testid="settings-discard"
              >
                Отменить
              </Button>
              <Button
                variant="primary"
                className="rounded-xl"
                isDisabled={!changed || busy}
                onPress={() => void save()}
                data-testid="settings-save"
              >
                Сохранить
              </Button>
            </Modal.Footer>
      </ModalSheet>
    </Modal>
  );
}
