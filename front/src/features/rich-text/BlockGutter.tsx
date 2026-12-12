'use client';

/* «+» слева от абзаца ✳ (12.12.2026, просьба владельца продукта, образец — Notion; ручки перетаскивания образца нет —
   его же решение). Стоит у блока под указателем, без указателя — у блока с курсором; в списке — у каждого пункта.
   Открывает рядом меню: фото, видео (ссылка — здесь же), виды абзаца. Фото и видео встают под блоком, а пустой абзац
   заменяют; вид меняет сам блок. На телефоне — у блока с курсором. */

import { Popover } from '@heroui/react';
import type { Editor } from '@tiptap/react';
import { Check, ImagePlus, Plus, SquarePlay, type LucideIcon } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';

import { parseYoutubeId } from '@/shared/lib/siteMedia';

/** Блок: узел верхнего уровня, под которым встаёт вставка; `top` — где стоит «+», от верха обёртки. */
type Block = { topPos: number; /** Сам блок; в списке — его пункт. */ pos: number; top: number };
export type GutterItem = { id: string; label: string; icon: LucideIcon; /** Сменить вид блока, у которого открыто меню. */ turn: (editor: Editor, at: { pos: number }) => void };

/** Вставить фото или ролик. Пустая строка следом — только в конце текста: там иначе негде печатать дальше. */
export function insertMedia(editor: Editor, nodes: object[], at?: { from: number; to: number }) {
  const { from, to } = at ?? editor.state.selection;
  // `- 1`: курсор внутри последнего абзаца стоит перед его закрывающей границей.
  const last = to >= editor.state.doc.content.size - 1;
  editor.chain().focus().insertContentAt({ from, to }, last ? [...nodes, { type: 'paragraph' }] : nodes).run();
}

const BUTTON = 24;
const LISTS = ['bulletList', 'orderedList'];

export function BlockGutter({ editor, items, onFiles, children }: { editor: Editor; items: GutterItem[]; onFiles: (files: File[], at: { from: number; to: number }) => void; children: ReactNode }) {
  const wrap = useRef<HTMLDivElement>(null);
  const file = useRef<HTMLInputElement>(null);
  /** Высота указателя над текстом; `null` — его нет или с тех пор печатали. */
  const mouse = useRef<number | null>(null);
  const [hover, setHover] = useState<Block | null>(null);
  const [caret, setCaret] = useState<Block | null>(null);
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  // Блок, у которого открыли меню: указатель тем временем уходит.
  const [held, setHeld] = useState<Block | null>(null);

  /** Блок по месту в документе: где он на экране сейчас. */
  const locate = useCallback(
    (pos: number, topPos: number): Block | null => {
      const el = editor.view.nodeDOM(pos);
      if (!(el instanceof HTMLElement) || !wrap.current) return null;
      const box = el.getBoundingClientRect();
      const line = parseFloat(getComputedStyle(el).lineHeight) || BUTTON;
      const media = el.matches('img, iframe');
      return { topPos, pos, top: box.top - wrap.current.getBoundingClientRect().top + (media ? 8 : (line - BUTTON) / 2) };
    },
    [editor],
  );

  /** Блок на высоте `y`: верхнего уровня, а в списке — его пункт. */
  const blockAt = useCallback(
    (y: number): Block | null => {
      let found: Block | null = null;
      editor.state.doc.forEach((node, topPos) => {
        const el = editor.view.nodeDOM(topPos);
        if (!(el instanceof HTMLElement) || el.getBoundingClientRect().top > y + 8) return;
        let pos = topPos;
        if (LISTS.includes(node.type.name))
          node.forEach((_li, offset) => {
            const li = editor.view.nodeDOM(topPos + 1 + offset);
            if (li instanceof HTMLElement && li.getBoundingClientRect().top <= y + 8) pos = topPos + 1 + offset;
          });
        found = locate(pos, topPos);
      });
      return found;
    },
    [editor, locate],
  );

  useEffect(() => {
    const follow = () => {
      if (editor.isDestroyed) return;
      const { $from } = editor.state.selection;
      const topPos = $from.depth ? $from.before(1) : $from.pos;
      const inList = $from.depth > 1 && LISTS.includes($from.node(1).type.name);
      setCaret(editor.isFocused ? locate(inList ? $from.before(2) : topPos, topPos) : null);
    };
    const typed = () => {
      // Печатают — «+» у курсора, а не у забытого над текстом указателя.
      mouse.current = null;
      setHover(null);
      follow();
    };
    const moved = () => {
      // Картинка или ролик догрузились, окно сузили — под указателем уже другой блок.
      setHover(mouse.current === null ? null : blockAt(mouse.current));
      follow();
    };
    const dom = editor.view.dom;
    editor.on('selectionUpdate', follow).on('update', typed).on('focus', follow).on('blur', follow);
    dom.addEventListener('load', moved, true);
    const size = new ResizeObserver(moved);
    size.observe(dom);
    return () => {
      editor.off('selectionUpdate', follow).off('update', typed).off('focus', follow).off('blur', follow);
      dom.removeEventListener('load', moved, true);
      size.disconnect();
    };
  }, [editor, locate, blockAt]);

  const block = held ?? hover ?? caret;

  /** Куда вставлять: пустой абзац заменяется, иначе — сразу под блоком верхнего уровня. */
  const target = (b: Block) => {
    const node = editor.state.doc.nodeAt(b.topPos);
    const end = b.topPos + (node?.nodeSize ?? 0);
    return node?.type.name === 'paragraph' && !node.content.size ? { from: b.topPos, to: end } : { from: end, to: end };
  };
  const close = () => {
    setOpen(false);
    setHeld(null);
    setUrl(null);
  };
  const id = parseYoutubeId(url ?? '');
  const addVideo = () => {
    if (!held || !id) return;
    insertMedia(editor, [{ type: 'youtube', attrs: { id } }], target(held));
    close();
  };

  const row = 'flex w-full cursor-pointer items-center gap-2.5 rounded-xl border-0 bg-transparent px-2.5 py-2 text-left font-[inherit] text-[13.5px] font-medium text-neutral-800 hover:bg-neutral-100 [&_svg]:text-neutral-500';
  return (
    <div
      ref={wrap}
      // Поля листа — часть обёртки: «+» стоит в них, и по дороге к нему блок не теряется.
      className="relative -mx-12 px-12 max-md:-mx-5 max-md:px-5"
      onMouseMove={(e: MouseEvent) => {
        mouse.current = e.clientY;
        if (!open) setHover(blockAt(e.clientY));
      }}
      onMouseLeave={() => {
        mouse.current = null;
        setHover(null);
      }}
    >
      <input
        ref={file}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        data-testid="text-image-input"
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = '';
          const b = held ?? caret;
          if (files.length) onFiles(files, b ? target(b) : { from: editor.state.doc.content.size, to: editor.state.doc.content.size });
          setHeld(null);
        }}
      />
      <div
        className={`absolute left-4 z-10 flex items-center transition-opacity duration-150 max-md:left-0 ${block ? '' : 'pointer-events-none opacity-0'}`}
        style={{ top: block?.top ?? 0 }}
        data-testid="block-gutter"
      >
        <Popover
          isOpen={open}
          onOpenChange={(v) => {
            if (!v) return close();
            setHeld(block);
            setOpen(true);
          }}
        >
          <Popover.Trigger aria-label="Добавить" className="flex size-6 cursor-pointer items-center justify-center rounded-md text-neutral-400 hover:bg-neutral-100 hover:text-neutral-900 max-md:size-5" data-testid="block-add">
            <Plus size={18} />
          </Popover.Trigger>
          <Popover.Content placement="bottom start" className="rounded-2xl">
            <Popover.Dialog className="p-1.5" aria-label="Добавить">
              {url === null ? (
                <div className="flex w-52 flex-col" data-testid="block-menu">
                  <button
                    type="button"
                    className={row}
                    onClick={() => {
                      // `held` остаётся: окно выбора файла закроется позже, а место вставки — это.
                      setOpen(false);
                      file.current?.click();
                    }}
                    data-testid="text-image"
                  >
                    <ImagePlus size={17} aria-hidden /> Фото
                  </button>
                  <button type="button" className={row} onClick={() => setUrl('')} data-testid="text-video">
                    <SquarePlay size={17} aria-hidden /> Видео
                  </button>
                  <span className="mx-2 my-1 h-px bg-neutral-100" aria-hidden />
                  {items.map((it) => (
                    <button
                      key={it.id}
                      type="button"
                      className={row}
                      onClick={() => {
                        const at = held;
                        close();
                        // После закрытия меню: оно возвращает фокус кнопке, и курсор из текста ушёл бы.
                        if (at) setTimeout(() => !editor.isDestroyed && it.turn(editor, at), 0);
                      }}
                      data-testid={'block-add-' + it.id}
                    >
                      <it.icon size={17} aria-hidden /> {it.label}
                    </button>
                  ))}
                </div>
              ) : (
                <form
                  className="flex items-center gap-2 p-1"
                  onSubmit={(e) => {
                    e.preventDefault();
                    addVideo();
                  }}
                >
                  <input
                    autoFocus
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    placeholder="Ссылка YouTube"
                    aria-label="Ссылка YouTube"
                    aria-invalid={!!url.trim() && !id}
                    className={`h-9 w-64 rounded-xl border bg-white px-3 font-[inherit] text-[13.5px] text-neutral-900 outline-none placeholder:text-neutral-400 max-md:w-52 max-md:text-[16px] ${url.trim() && !id ? 'border-red-400' : 'border-neutral-200 focus:border-brand-400'}`}
                    data-testid="text-video-input"
                  />
                  <button type="submit" aria-label="Вставить видео" disabled={!id} className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border-0 bg-neutral-900 p-0 text-white disabled:cursor-default disabled:bg-neutral-100 disabled:text-neutral-400" data-testid="text-video-add">
                    <Check size={16} />
                  </button>
                </form>
              )}
            </Popover.Dialog>
          </Popover.Content>
        </Popover>
      </div>
      {children}
    </div>
  );
}
