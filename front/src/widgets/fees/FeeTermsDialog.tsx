'use client';

/* Сумма и основание годового взноса — окном ✳ (09.12.2026, просьба владельца продукта: «диалогом»; Э2.5 карты ролей
   «положения и приказы видны плательщику»). Открывается плиткой «Взнос» на «Спортсменах»; отдельной страницы нет. Сумма
   меняется вместе с основанием — без основания «Сохранить» неактивна; файл основания прикладывается сразу (строка года
   есть всегда). */

import { Button, Input, Label, Modal, TextField } from '@heroui/react';
import { FileText, Paperclip } from 'lucide-react';
import { useRef, useState } from 'react';

import { updateFeeTerms, uploadFeeBasis, type Fee, type FeeTerms } from '@/entities/fee';
import { DateInput } from '@/shared/ui/DateInput';
import { ModalSheet } from '@/shared/ui/ModalSheet';

export function FeeTermsDialog({ fee, onClose, onSaved }: { fee: Fee; onClose: () => void; onSaved: () => void }) {
  const [d, setD] = useState<FeeTerms>({ amount: Number(fee.amount) ? fee.amount : '', basisTitle: fee.basisTitle, basisNumber: fee.basisNumber, validFrom: fee.validFrom });
  const [file, setFile] = useState<string | null>(fee.basisFile);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const set = (patch: Partial<FeeTerms>) => setD((v) => ({ ...v, ...patch }));
  const ready = Number(d.amount.replace(',', '.').replace(/\s/g, '')) > 0 && !!d.basisTitle.trim();

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await updateFeeTerms(fee.id, d);
      onSaved();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function attach(f: File) {
    setBusy(true);
    setError(null);
    try {
      setFile((await uploadFeeBasis(fee.id, f)).basisFile);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <ModalSheet size="sm" testId="fee-kind-dialog" isOpen onOpenChange={(v) => !v && onClose()}>
      <Modal.CloseTrigger aria-label="Закрыть" />
      <Modal.Header>
        <Modal.Heading className="text-lg font-semibold">
          {fee.title} · {fee.year}
        </Modal.Heading>
      </Modal.Header>
      <Modal.Body className="flex flex-col gap-3">
        <TextField value={d.amount} onChange={(v) => set({ amount: v })}>
          <Label>Сумма, ₸</Label>
          <Input inputMode="decimal" data-testid="fee-kind-amount" />
        </TextField>
        <TextField value={d.basisTitle} onChange={(v) => set({ basisTitle: v })}>
          <Label>Документ-основание</Label>
          <Input placeholder="Приказ о размере взноса" data-testid="fee-kind-basis-title" />
        </TextField>
        <div className="grid grid-cols-2 gap-3">
          <TextField value={d.basisNumber} onChange={(v) => set({ basisNumber: v })}>
            <Label>Номер</Label>
            <Input data-testid="fee-kind-basis-number" />
          </TextField>
          <DateInput label="Действует с" value={d.validFrom} onChange={(v) => set({ validFrom: v })} testId="fee-kind-valid-from" />
        </div>
        <div className="flex items-center gap-2">
          <input
            ref={picker}
            type="file"
            accept=".pdf,.png,.jpg,.jpeg,.webp"
            className="hidden"
            data-testid="fee-kind-basis-input"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) void attach(f);
            }}
          />
          <Button size="sm" variant="secondary" className="rounded-xl" isDisabled={busy} onPress={() => picker.current?.click()} data-testid="fee-kind-basis-upload">
            <Paperclip size={14} /> {file ? 'Заменить файл' : 'Приложить файл'}
          </Button>
          {file && (
            <a href={file} target="_blank" rel="noreferrer" className="inline-flex min-w-0 items-center gap-1 truncate text-[13px] text-brand-700 hover:underline" data-testid="fee-kind-basis-file">
              <FileText size={14} /> Документ
            </a>
          )}
        </div>
        {error && (
          <p className="m-0 text-[13px] text-red-600" data-testid="fee-kind-error">
            {error}
          </p>
        )}
      </Modal.Body>
      <Modal.Footer className="flex justify-end gap-2">
        <Button variant="tertiary" onPress={onClose}>
          Закрыть
        </Button>
        <Button variant="primary" isDisabled={busy || !ready} onPress={() => void save()} data-testid="fee-kind-save">
          Сохранить
        </Button>
      </Modal.Footer>
    </ModalSheet>
  );
}
