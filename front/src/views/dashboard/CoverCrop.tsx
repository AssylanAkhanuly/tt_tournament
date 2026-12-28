'use client';

/* Обрезка обложки новости ✳ 28.12.2026 (просьба владельца продукта: «обрезать, перетаскивая»): рамка на снимке — за края и углы её
   тянут, за середину переносят (`react-image-crop`). Форма — свободная или 16:9, 4:3, квадрат, 3:4: рамка держит её, пока её
   тянут. Масштаба нет: рамку делают меньше. Обрезанное собирается на холсте в полном размере и уходит в редактор файлом — на
   сервер он попадёт вместе с новостью. */

import { Button, Modal, ToggleButton, ToggleButtonGroup } from '@heroui/react';
import { useEffect, useState } from 'react';
import ReactCrop, { centerCrop, makeAspectCrop, type PercentCrop } from 'react-image-crop';
import 'react-image-crop/dist/ReactCrop.css';

import { ModalSheet } from '@/shared/ui/ModalSheet';

const SHAPES: { id: string; label: string; aspect?: number }[] = [
  { id: 'free', label: 'Свободно' },
  { id: '16:9', label: '16:9', aspect: 16 / 9 },
  { id: '4:3', label: '4:3', aspect: 4 / 3 },
  { id: '1:1', label: '1:1', aspect: 1 },
  { id: '3:4', label: '3:4', aspect: 3 / 4 },
];

async function cut(src: string, area: { x: number; y: number; width: number; height: number }, source: File): Promise<File> {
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

/** Наибольшая рамка формы посередине снимка; свободная — весь снимок. */
function frameOf(aspect: number | undefined, width: number, height: number): PercentCrop {
  if (!aspect) return { unit: '%', x: 0, y: 0, width: 100, height: 100 };
  const whole = aspect > width / height ? ({ unit: '%', width: 100 } as const) : ({ unit: '%', height: 100 } as const);
  return centerCrop(makeAspectCrop(whole, aspect, width, height), width, height);
}

export function CoverCrop({ file, onClose, onDone }: { file: File; onClose: () => void; onDone: (f: File) => void }) {
  const [src, setSrc] = useState<string | null>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [shape, setShape] = useState('free');
  const [crop, setCrop] = useState<PercentCrop>();
  const [error, setError] = useState<string | null>(null);
  const aspect = SHAPES.find((s) => s.id === shape)?.aspect;

  useEffect(() => {
    const url = URL.createObjectURL(file);
    const id = requestAnimationFrame(() => setSrc(url));
    return () => {
      cancelAnimationFrame(id);
      URL.revokeObjectURL(url);
    };
  }, [file]);

  const save = () => {
    if (!src || !size || !crop) return;
    const px = (percent: number, side: number) => Math.round((percent / 100) * side);
    const area = { x: px(crop.x, size.width), y: px(crop.y, size.height), width: Math.max(1, px(crop.width, size.width)), height: Math.max(1, px(crop.height, size.height)) };
    void cut(src, area, file).then(onDone, (e: Error) => setError(e.message));
  };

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
            const id = String([...keys][0]);
            setShape(id);
            // «Свободно» рамку не сбрасывает: выбранное дальше тянут как угодно.
            const next = SHAPES.find((s) => s.id === id)?.aspect;
            if (next && size) setCrop(frameOf(next, size.width, size.height));
          }}
          className="w-full [&>*]:flex-1"
        >
          {SHAPES.map((s) => (
            <ToggleButton key={s.id} id={s.id} data-testid={'cover-shape-' + s.id}>
              {s.label}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
        {/* Поле вокруг снимка — чтобы ручки у самого края были видны целиком и под палец. */}
        <div className="flex min-h-48 items-center justify-center rounded-xl bg-sky-950 p-4" data-testid="cover-crop-area">
          {src && (
            <ReactCrop
              crop={crop}
              aspect={aspect}
              minWidth={48}
              minHeight={48}
              keepSelection
              ruleOfThirds
              onChange={(_, percent) => setCrop(percent)}
              className="[--rc-border-color:white] [--rc-drag-handle-bg-colour:white] [--rc-drag-handle-size:14px]"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- файл с диска, ещё не загружен */}
              <img
                src={src}
                alt=""
                className="block max-h-[min(24rem,50vh)] w-auto max-w-full"
                onLoad={({ currentTarget: { naturalWidth: width, naturalHeight: height } }) => {
                  setSize({ width, height });
                  setCrop(frameOf(aspect, width, height));
                }}
              />
            </ReactCrop>
          )}
        </div>
        {error && <p className="m-0 text-[13px] text-red-600" role="alert">{error}</p>}
      </Modal.Body>
      <Modal.Footer>
        <Button variant="tertiary" className="rounded-xl" onPress={onClose}>
          Отмена
        </Button>
        <Button variant="primary" className="rounded-xl" isDisabled={!size || !crop?.width || !crop.height} onPress={save} data-testid="cover-crop-save">
          Обрезать
        </Button>
      </Modal.Footer>
    </ModalSheet>
  );
}
