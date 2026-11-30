'use client';

/* Шаблон документа ✳ (30.11.2026, роль 25, flows/25 Э25.4): «Загрузить новую версию» — выбор файла и
   отправка сразу (новая версия становится действующей), «Версии» — прежние на чтение со скачиванием.
   Какие файлы годятся и кто может — решает сервер, отказ — его текстом. HeroUI + Tailwind. */

import { Button, Modal, Tooltip, useOverlayState } from '@heroui/react';
import { Download, History, Upload } from 'lucide-react';
import { useRef, useState } from 'react';

import { templateFileUrl, uploadTemplate, type DocumentTemplate } from '@/entities/legal';
import { downloadFile } from '@/shared/lib/download';
import { ModalSheet } from '@/shared/ui/ModalSheet';

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');

export function UploadTemplateButton({ template, onUploaded }: { template: DocumentTemplate; onUploaded: (list: DocumentTemplate[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function send(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      onUploaded(await uploadTemplate(template.kind, file));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  }
  return (
    <span className="inline-flex items-center gap-2">
      {error && <span className="text-[12px] text-red-600" data-testid="template-error">{error}</span>}
      <input
        ref={input}
        type="file"
        accept=".pdf,.doc,.docx,.rtf,.odt"
        className="hidden"
        onChange={(e) => void send(e.target.files?.[0])}
        data-testid="template-file"
      />
      <Tooltip>
        <Button isIconOnly size="sm" variant="ghost" className="rounded-xl" aria-label="Загрузить новую версию" isDisabled={busy} onPress={() => input.current?.click()} data-testid="template-upload">
          <Upload size={16} />
        </Button>
        <Tooltip.Content>Загрузить новую версию</Tooltip.Content>
      </Tooltip>
    </span>
  );
}

export function TemplateVersions({ template }: { template: DocumentTemplate }) {
  const state = useOverlayState();
  return (
    <Modal state={state}>
      <Tooltip>
        <Button isIconOnly size="sm" variant="ghost" className="rounded-xl" aria-label="Версии" isDisabled={!template.versions.length} data-testid="template-versions-open">
          <History size={16} />
        </Button>
        <Tooltip.Content>Версии</Tooltip.Content>
      </Tooltip>
      <ModalSheet size="md" testId="template-versions">
        <Modal.CloseTrigger />
        <Modal.Header>
          <Modal.Heading className="text-lg font-semibold">{template.title}</Modal.Heading>
        </Modal.Header>
        <Modal.Body className="p-0">
          <ul className="m-0 flex list-none flex-col p-0">
            {template.versions.map((v, i) => (
              <li key={v.id} className="flex items-center gap-3 border-b border-neutral-100 py-3 last:border-b-0" data-testid="template-version" data-current={i === 0 ? 'true' : 'false'}>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-[14px] font-medium">{v.name}</span>
                  <span className="text-[12px] text-neutral-500">{[when(v.uploadedAt), v.uploadedBy].filter(Boolean).join(' · ')}{i === 0 ? ' · действующая' : ''}</span>
                </span>
                <Button isIconOnly size="sm" variant="ghost" className="rounded-xl" aria-label={'Скачать ' + v.name} onPress={() => downloadFile(templateFileUrl(v.id))}>
                  <Download size={16} />
                </Button>
              </li>
            ))}
          </ul>
        </Modal.Body>
      </ModalSheet>
    </Modal>
  );
}
