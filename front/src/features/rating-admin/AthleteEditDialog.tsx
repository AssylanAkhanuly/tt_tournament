'use client';

/* «Личные данные» спортсмена ✳ (30.11.2026) — председатель ГСК правит ФИО,
   регион, дату или год рождения и пол (RATING.md 3.6.1). Значение рейтинга
   здесь не правится — для него «Редактировать».

   Регион — из списка сервера (`useRegions`), как при заведении. Прежнее
   написание у перенесённой карточки («БҚО») стоит в выборе первым пунктом,
   пока его не сменят: сервер оставляет его как есть, а новым не примет
   (вопрос 5.21). Год вводится, только когда даты нет: иначе его выводит
   сервер из даты. На сервер уходит только изменённое; что изменилось,
   сервер пишет нулевой строкой истории.

   Окно управляемое: открывает его пункт меню «⋯» на карточке. HeroUI +
   Tailwind; на телефоне — панель снизу (`ModalSheet`). */

import { Button, Modal } from '@heroui/react';
import { useState } from 'react';

import { updateAthlete, useRegions, type AthletePatch, type RatingProfile } from '@/entities/rating';
import { DateInput, FormGrid, TextInput } from '@/shared/kit/app';
import { ModalSheet } from '@/shared/ui/ModalSheet';

import { FormError, SelectField } from './fields';

const SEXES: [NonNullable<AthletePatch['sex']>, string][] = [
  ['', '—'],
  ['m', 'Мужской'],
  ['f', 'Женский'],
];

type Draft = { name: string; region: string; sex: '' | 'm' | 'f'; birthDate: string; birthYear: string };

const draftOf = (p: RatingProfile): Draft => ({
  name: p.name,
  region: p.region,
  sex: (p.sex as Draft['sex']) || '',
  birthDate: p.birthDate ?? '',
  birthYear: p.birthYear === null ? '' : String(p.birthYear),
});

/** Только изменённое. Год — когда даты нет. */
function patchOf(d: Draft, p: RatingProfile): AthletePatch {
  const out: AthletePatch = {};
  if (d.name.trim() !== p.name) out.name = d.name.trim();
  if (d.region !== p.region) out.region = d.region;
  if (d.sex !== (p.sex || '')) out.sex = d.sex;
  if (d.birthDate !== (p.birthDate ?? '')) out.birthDate = d.birthDate || null;
  const year = d.birthYear.trim() === '' ? null : Number(d.birthYear);
  if (!d.birthDate && year !== p.birthYear) out.birthYear = year;
  return out;
}

export function AthleteEditDialog({
  profile,
  isOpen,
  onOpenChange,
  onSaved,
}: {
  profile: RatingProfile;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: (profile: RatingProfile) => void;
}) {
  const regions = useRegions();
  const [draft, setDraft] = useState<Draft>(() => draftOf(profile));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openedFor, setOpenedFor] = useState(false);

  // Открыли заново — снова сохранённое (состояние сбрасывается при открытии, а не эффектом).
  if (isOpen && !openedFor) {
    setOpenedFor(true);
    setDraft(draftOf(profile));
    setError(null);
  } else if (!isOpen && openedFor) setOpenedFor(false);

  const patch = patchOf(draft, profile);
  const yearBad = !draft.birthDate && draft.birthYear.trim() !== '' && !/^\d{4}$/.test(draft.birthYear.trim());
  const ready = draft.name.trim() !== '' && !yearBad && Object.keys(patch).length > 0;
  const list = regions.data ?? [];
  // Прежнее написание вне списка — первым пунктом, чтобы выбор его показал.
  const options: [string, string][] = [
    ['', '—'],
    ...(profile.region && !list.includes(profile.region) ? [[profile.region, profile.region] as [string, string]] : []),
    ...list.map((r) => [r, r] as [string, string]),
  ];
  const set = (p: Partial<Draft>) => setDraft((d) => ({ ...d, ...p }));

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const saved = await updateAthlete(profile.userId, patch);
      onOpenChange(false);
      onSaved(saved);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <ModalSheet isOpen={isOpen} onOpenChange={onOpenChange} size="md" testId="athlete-edit-dialog">
      <Modal.CloseTrigger aria-label="Закрыть" />
      <Modal.Header>
        <Modal.Heading className="text-lg font-semibold">Личные данные</Modal.Heading>
      </Modal.Header>
      <Modal.Body className="flex flex-col gap-3">
        <FormGrid>
          <TextInput label="Фамилия Имя Отчество" value={draft.name} onChange={(name) => set({ name })} wide />
          <SelectField label="Регион" value={draft.region} options={options} onChange={(region) => set({ region })} />
          <SelectField label="Пол" value={draft.sex} options={SEXES} onChange={(sex) => set({ sex })} />
          <DateInput label="Дата рождения" value={draft.birthDate} onChange={(birthDate) => set({ birthDate })} />
          {!draft.birthDate && (
            <TextInput label="Год рождения" value={draft.birthYear} bad={yearBad} onChange={(birthYear) => set({ birthYear: birthYear.replace(/\D/g, '').slice(0, 4) })} />
          )}
        </FormGrid>
        <FormError text={error} />
      </Modal.Body>
      <Modal.Footer>
        <Button variant="tertiary" className="rounded-xl" onPress={() => onOpenChange(false)}>
          Отмена
        </Button>
        <Button variant="primary" className="rounded-xl" isDisabled={busy || !ready} isPending={busy} onPress={() => void save()} data-testid="athlete-edit-submit">
          Сохранить
        </Button>
      </Modal.Footer>
    </ModalSheet>
  );
}
