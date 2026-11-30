'use client';

/* «Добавить документ» в кабинете судьи ✳ (30.11.2026; flows/00j Э0.8 «Загрузить удостоверение», Э0.11
   «Награды и документы»; REFEREES.md «Документы»). Окно: вид документа (виды и категории — справочник
   сервера, таблицы Положения), у удостоверения — категория, название, дата, у офлайн-семинара — отметка
   «за пределами региона учёта» (коэффициент 1,5), файл — PDF, JPG или PNG. Документ ложится черновиком:
   добавить можно в любой момент, подать — кнопкой в строке (Э0.11). Отказ сервера — под полем.
   HeroUI + Tailwind, окно — `ModalSheet`. */

import { Button, Checkbox, Input, Label, Modal, TextField } from '@heroui/react';
import { Paperclip } from 'lucide-react';
import { useRef, useState } from 'react';

import { createDocument, RefereeRequestError, type Catalog, type RefereeDocument } from '@/entities/referee';
import { DateInput } from '@/shared/ui/DateInput';
import { ModalSheet } from '@/shared/ui/ModalSheet';
import { Picker } from '@/shared/ui/Picker';

const Err = ({ text, testId }: { text?: string; testId: string }) =>
  text ? (
    <span className="text-[12px] text-red-600" data-testid={testId}>
      {text}
    </span>
  ) : null;

export function DocumentUploadDialog({ catalog, isOpen, onOpenChange, onCreated, initialKind }: {
  catalog: Catalog | null;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (d: RefereeDocument) => void;
  /** С какого вида открыть: «Загрузить удостоверение» открывает окно сразу на нём. */
  initialKind?: string;
}) {
  const [kind, setKind] = useState<string | null>(initialKind ?? null);
  const [category, setCategory] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [eventDate, setEventDate] = useState<string | null>(null);
  const [outside, setOutside] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const reset = () => {
    setKind(initialKind ?? null);
    setCategory(null);
    setTitle('');
    setEventDate(null);
    setOutside(false);
    setFile(null);
    setErrors({});
    setFailure(null);
  };
  const close = (open: boolean) => {
    if (!open) reset();
    onOpenChange(open);
  };

  async function save() {
    if (!kind || !file) return;
    setBusy(true);
    setErrors({});
    setFailure(null);
    try {
      const created = await createDocument({ kind, title, eventDate, category: kind === 'category' ? category : null, outsideRegion: kind === 'seminar_offline' && outside, file });
      onCreated(created);
      close(false);
    } catch (e) {
      if (e instanceof RefereeRequestError && Object.keys(e.fields).length) setErrors(e.fields);
      else setFailure((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <ModalSheet isOpen={isOpen} onOpenChange={close} testId="upload-dialog">
      <Modal.CloseTrigger aria-label="Закрыть" />
      <Modal.Header>
        <Modal.Heading>Новый документ</Modal.Heading>
      </Modal.Header>
      <Modal.Body className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <Picker
            label="Вид документа"
            showLabel
            value={kind}
            options={(catalog?.kinds ?? []).map((k) => ({ id: k.id, label: k.label }))}
            onChange={setKind}
            testId="upload-kind"
          />
          <Err text={errors.kind} testId="upload-kind-error" />
        </div>
        {kind === 'category' && (
          <div className="flex flex-col gap-1">
            <Picker
              label="Категория"
              showLabel
              value={category}
              options={(catalog?.categories ?? []).map((c) => ({ id: c.id, label: c.label }))}
              onChange={setCategory}
              testId="upload-category"
            />
            <Err text={errors.category} testId="upload-category-error" />
          </div>
        )}
        <TextField value={title} onChange={setTitle} isInvalid={!!errors.title} validationBehavior="aria" className="flex flex-col gap-1.5">
          <Label>Название</Label>
          <Input placeholder="Удостоверение № …, семинар, грамота" maxLength={300} className="rounded-xl max-md:text-[16px]" data-testid="upload-title" />
          <Err text={errors.title} testId="upload-title-error" />
        </TextField>
        <div className="flex flex-col gap-1">
          <DateInput label="Дата" value={eventDate} onChange={setEventDate} testId="upload-date" />
          <Err text={errors.event_date} testId="upload-date-error" />
        </div>
        {kind === 'seminar_offline' && (
          <Checkbox isSelected={outside} onChange={setOutside} data-testid="upload-outside">
            <Checkbox.Content>
              <Checkbox.Control>
                <Checkbox.Indicator />
              </Checkbox.Control>
              <Label>За пределами региона учёта</Label>
            </Checkbox.Content>
          </Checkbox>
        )}
        <div className="flex flex-col gap-1.5">
          <Label>Файл</Label>
          <input
            ref={input}
            type="file"
            accept={(catalog?.fileTypes ?? ['.pdf', '.jpg', '.jpeg', '.png']).join(',')}
            className="hidden"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            data-testid="upload-file-input"
          />
          <Button variant="secondary" className="w-fit max-w-full rounded-xl" onPress={() => input.current?.click()} data-testid="upload-file">
            <Paperclip size={15} />
            <span className="truncate">{file ? file.name : 'Выбрать файл'}</span>
          </Button>
          <Err text={errors.file} testId="upload-file-error" />
        </div>
        {failure && (
          <p className="m-0 text-[13px] text-red-600" role="alert" data-testid="upload-error">
            {failure}
          </p>
        )}
      </Modal.Body>
      <Modal.Footer>
        <Button variant="tertiary" className="rounded-xl" onPress={() => close(false)}>
          Закрыть
        </Button>
        <Button
          variant="primary"
          className="rounded-xl"
          isDisabled={busy || !kind || !title.trim() || !file || (kind === 'category' && !category)}
          onPress={() => void save()}
          data-testid="upload-save"
        >
          Добавить
        </Button>
      </Modal.Footer>
    </ModalSheet>
  );
}
