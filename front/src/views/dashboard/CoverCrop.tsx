'use client';

/* Обрезка обложки новости ✳ 28.12.2026 (просьба владельца продукта): форма (как в файле, 16:9, 4:3, квадрат, 3:4), масштаб и
   сдвиг снимка (`react-easy-crop`, как у снимков сборной). Обрезанное собирается на холсте в полном размере и уходит в
   редактор файлом — на сервер он попадёт вместе с новостью. */

import { Button, Modal, ToggleButton, ToggleButtonGroup } from '@heroui/react';
import { useCallback, useEffect, useState } from 'react';
import Cropper, { type Area } from 'react-easy-crop';

import { ModalSheet } from '@/shared/ui/ModalSheet';

const SHAPES: { id: string; label: string; aspect: number | null }[] = [
  { id: 'file', label: 'Как в файле', aspect: null },
  { id: '16:9', label: '16:9', aspect: 16 / 9 },
  { id: '4:3', label: '4:3', aspect: 4 / 3 },
  { id: '1:1', label: '1:1', aspect: 1 },
  { id: '3:4', label: '3:4', aspect: 3 / 4 },
];

async function cut(src: string, area: Area, source: File): Promise<File> {
  const img = new Image();
  img.src = src;
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = area.width;
  canvas.height = area.height;
  canvas.getContext('2d')!.drawImage(img, area.x, area.y, area.width, area.height, 0, 0, area.width, area.height);
  // Прозрачность бывает у PNG; остальное — JPEG.
  const type = source.type === 'image/png' ? 'image/png' : 'image/jpeg';
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, type, 0.92));
  if (!blob) throw new Error('Не удалось обрезать обложку');
  return new File([blob], (source.name.replace(/\.[^.]+$/, '') || 'cover') + (type === 'image/png' ? '.png' : '.jpg'), { type });
}

export function CoverCrop({ file, onClose, onDone }: { file: File; onClose: () => void; onDone: (f: File) => void }) {
  const [src, setSrc] = useState<string | null>(null);
  const [natural, setNatural] = useState(16 / 9);
  const [shape, setShape] = useState('file');
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [area, setArea] = useState<Area | null>(null);
  const [error, setError] = useState<string | null>(null);
  const onComplete = useCallback((_: Area, px: Area) => setArea(px), []);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    const id = requestAnimationFrame(() => setSrc(url));
    return () => {
      cancelAnimationFrame(id);
      URL.revokeObjectURL(url);
    };
  }, [file]);

  return (
    <ModalSheet isOpen onOpenChange={(v) => !v && onClose()} size="lg" testId="cover-crop">
      <Modal.CloseTrigger />
      <Modal.Header>
        <Modal.Heading className="text-lg font-semibold">Обложка</Modal.Heading>
      </Modal.Header>
      <Modal.Body className="flex flex-col gap-4">
        <ToggleButtonGroup
          size="sm"
          aria-label="Форма"
          selectionMode="single"
          disallowEmptySelection
          selectedKeys={[shape]}
          onSelectionChange={(keys) => {
            setShape(String([...keys][0]));
            setCrop({ x: 0, y: 0 });
          }}
          className="w-full [&>*]:flex-1"
        >
          {SHAPES.map((s) => (
            <ToggleButton key={s.id} id={s.id} data-testid={'cover-shape-' + s.id}>
              {s.label}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
        <div className="relative h-96 overflow-hidden rounded-xl bg-sky-950 max-md:h-72" data-testid="cover-crop-area">
          {src && (
            <Cropper
              image={src}
              crop={crop}
              zoom={zoom}
              maxZoom={4}
              aspect={SHAPES.find((s) => s.id === shape)?.aspect ?? natural}
              onMediaLoaded={(m) => setNatural(m.naturalWidth / m.naturalHeight)}
              onCropChange={setCrop}
              onZoomChange={setZoom}
              onCropComplete={onComplete}
            />
          )}
        </div>
        <label className="flex items-center gap-3 text-[13px] text-neutral-600">
          Масштаб
          <input type="range" min={1} max={4} step={0.01} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="flex-1 accent-[var(--color-brand-500)]" data-testid="cover-zoom" />
        </label>
        {error && <p className="m-0 text-[13px] text-red-600" role="alert">{error}</p>}
      </Modal.Body>
      <Modal.Footer>
        <Button variant="tertiary" className="rounded-xl" onPress={onClose}>
          Отмена
        </Button>
        <Button variant="primary" className="rounded-xl" isDisabled={!src || !area} onPress={() => void (src && area && cut(src, area, file).then(onDone, (e: Error) => setError(e.message)))} data-testid="cover-crop-save">
          Обрезать
        </Button>
      </Modal.Footer>
    </ModalSheet>
  );
}
