'use client';

/* «Настройки» сезона Лиги ✳ (19.11.2026, решение владельца продукта: «как у
   игроков в турнире») — кнопка в шапке сезона на «Лигах» и «Командах»
   ✳ (30.12.2026), окно: год сезона, регистрация, взносы; заголовок отделён чертой, настройки —
   строками «подпись слева, поле справа». «Регистрация команд» — окно, в
   которое клуб заявляет команду сам; у открытой строкой ниже — необязательный
   срок «до» (включительно). «Сезон завершён» отсюда снят ✳ (30.11.2026):
   сезон закрывается с итогами в разделе «Итоги» (LEAGUE.md «Итоги сезона»).

   Правки — черновик, как у приёма заявок турнира: на сервер уходят разом по
   «Сохранить», «Отменить» возвращает сохранённое, обе неактивны без правок;
   панель всегда открывается с сохранённым. HeroUI + Tailwind. */

import { Button, Input, Label, Modal, Switch, TextField, useOverlayState } from '@heroui/react';
import { Settings } from 'lucide-react';
import { useState } from 'react';

import { GENDER_LABEL, setDivisionFee, updateSeason, type Division, type Season } from '@/entities/league';
import { DateInput } from '@/shared/ui/DateInput';
import { ModalSheet } from '@/shared/ui/ModalSheet';

type League = Pick<Division, 'id' | 'name' | 'gender' | 'fee'>;
/** `fees` — взнос по лигам, как в поле: пусто — не задан, 0 — без взноса ✳ 29.12.2026. */
type Draft = { year: string; open: boolean; until: string | null; fees: Record<string, string> };
const draftOf = (s: Season, divisions: League[]): Draft => ({
  year: String(s.year),
  open: s.registration.open,
  until: s.registration.until,
  fees: Object.fromEntries(divisions.map((d) => [d.id, d.fee === null ? '' : String(Number(d.fee))])),
});

function SettingSwitch({ label, value, onChange, testId }: { label: string; value: boolean; onChange: (v: boolean) => void; testId: string }) {
  return (
    <Switch isSelected={value} onChange={onChange} className="w-full" data-testid={testId}>
      <Switch.Content className="w-full justify-between">
        <Label className="text-[14px] font-medium">{label}</Label>
        <Switch.Control>
          <Switch.Thumb />
        </Switch.Control>
      </Switch.Content>
    </Switch>
  );
}

export function SeasonSettings({ season, divisions, onChanged }: { season: Season; divisions: League[]; onChanged: () => void }) {
  const saved = draftOf(season, divisions);
  const [draft, setDraft] = useState<Draft>(saved);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const state = useOverlayState({
    onOpenChange: (isOpen) => {
      if (isOpen) {
        setDraft(draftOf(season, divisions));
        setError(null);
      }
    },
  });
  const window = draft.open !== saved.open || draft.until !== saved.until;
  const fees = divisions.filter((d) => (draft.fees[d.id] ?? '') !== saved.fees[d.id]);
  const year = draft.year !== saved.year;
  const changed = year || window || fees.length > 0;

  async function save() {
    setBusy(true);
    setError(null);
    try {
      for (const d of fees) await setDivisionFee(d.id, draft.fees[d.id]);
      if (year || window)
        await updateSeason(season.id, {
          ...(year && { year: Number(draft.year) }),
          registrationOpen: draft.open,
          // У закрытой регистрации срока нет: ему нечего ограничивать.
          registrationUntil: draft.open ? draft.until : null,
        });
      onChanged();
      state.close();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal state={state}>
      <Button variant="outline" size="sm" className="rounded-xl" data-testid="season-settings">
        <Settings size={16} /> Настройки
      </Button>
      <ModalSheet testId="season-settings-drawer">
            <Modal.Header>
              <Modal.Heading className="text-lg font-semibold">Настройки</Modal.Heading>
            </Modal.Header>
            <Modal.Body className="pt-5">
              <section className="flex flex-col gap-4">
                <TextField value={draft.year} onChange={(v) => setDraft((d) => ({ ...d, year: v.replace(/\D/g, '').slice(0, 4) }))} className="flex-row items-center justify-between gap-4">
                  <Label className="text-[14px] font-medium">Год</Label>
                  <Input inputMode="numeric" className="w-36 rounded-xl text-right" data-testid="season-year" />
                </TextField>
                <SettingSwitch
                  label="Регистрация команд"
                  value={draft.open}
                  onChange={(open) => setDraft((d) => ({ ...d, open }))}
                  testId="season-registration-switch"
                />
                {draft.open && (
                  <DateInput
                    inline
                    label="Срок, до"
                    value={draft.until}
                    onChange={(until) => setDraft((d) => ({ ...d, until }))}
                    testId="season-registration-until"
                  />
                )}
                {draft.open && draft.until && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="w-fit self-end rounded-xl"
                    onPress={() => setDraft((d) => ({ ...d, until: null }))}
                  >
                    Без срока
                  </Button>
                )}
                {divisions.length > 0 && (
                  <div className="flex flex-col gap-2 border-t border-neutral-200 pt-4">
                    <span className="text-[14px] font-medium">Взнос команды, ₸</span>
                    {divisions.map((d) => (
                      <TextField key={d.id} value={draft.fees[d.id] ?? ''} onChange={(v) => setDraft((p) => ({ ...p, fees: { ...p.fees, [d.id]: v.replace(/[^\d.,]/g, '') } }))} className="flex-row items-center justify-between gap-4">
                        <Label className="min-w-0 flex-1 truncate text-[14px] font-normal">{`${d.name} · ${GENDER_LABEL[d.gender].toLowerCase()}`}</Label>
                        <Input inputMode="decimal" placeholder="Не задан" className="w-36 rounded-xl text-right" data-testid="division-fee" />
                      </TextField>
                    ))}
                  </div>
                )}
                {error && (
                  <p className="text-[13px] text-red-600" data-testid="season-error">
                    {error}
                  </p>
                )}
              </section>
            </Modal.Body>
            <Modal.Footer className="flex justify-end gap-2">
              <Button variant="tertiary" className="rounded-xl" isDisabled={!changed || busy} onPress={() => setDraft(saved)}>
                Отменить
              </Button>
              <Button
                variant="primary"
                className="rounded-xl"
                isDisabled={!changed || draft.year.length !== 4 || busy}
                onPress={() => void save()}
                data-testid="season-save"
              >
                Сохранить
              </Button>
            </Modal.Footer>
          </ModalSheet>
    </Modal>
  );
}
