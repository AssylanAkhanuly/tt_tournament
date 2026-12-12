'use client';

/* Редактор текста с форматированием ✳ (12.12.2026, просьба владельца продукта; образец — редактор Inkwise,
   dribbble.com/shots/27222028). TipTap (MIT, поверх ProseMirror): вид целиком свой, библиотека отвечает за правку.
   Слева от абзаца — «+» (`BlockGutter`). Панель всплывает над выделенным: вид абзаца, жирный, курсив, подчёркнутый, зачёркнутый, ссылка, «Комментарий».
   Наружу — HTML; в базу он попадает только через `sanitizeHtml` сервера, и набор узлов здесь — тот же, что его белый
   список (заголовки h2–h4, списки, цитата, таблицы, картинки, ролик YouTube, верхний и нижний индекс): тексты старого сайта
   открываются и сохраняются без потерь. */

import { Dropdown, Label } from '@heroui/react';
import Image from '@tiptap/extension-image';
import Subscript from '@tiptap/extension-subscript';
import Superscript from '@tiptap/extension-superscript';
import { TableKit } from '@tiptap/extension-table';
import { Placeholder } from '@tiptap/extensions';
import { TextSelection } from '@tiptap/pm/state';
import { EditorContent, useEditor, useEditorState, type Editor } from '@tiptap/react';
import { BubbleMenu } from '@tiptap/react/menus';
import StarterKit from '@tiptap/starter-kit';
import { Bold, Check, ChevronDown, Heading1, Heading2, Heading3, Italic, Link2, List, ListOrdered, MessageSquareText, Pilcrow, Quote, Strikethrough, Underline, Unlink, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';

import { TEXT_COLOR_CLASSES, TEXT_COLORS } from '@/shared/lib/textColors';
import { parseYoutubeId } from '@/shared/lib/siteMedia';

import { BlockGutter, insertMedia, type GutterItem } from './BlockGutter';
import { TextColorMark } from './TextColorMark';
import { Youtube } from './Youtube';

type Block = { id: string; label: string; icon: LucideIcon; on: (e: Editor) => boolean; set: (e: Editor) => void };

const BLOCKS: Block[] = [
  { id: 'p', label: 'Текст', icon: Pilcrow, on: (e) => e.isActive('paragraph') && !e.isActive('listItem') && !e.isActive('blockquote'), set: (e) => void e.chain().focus().clearNodes().run() },
  { id: 'h2', label: 'Заголовок 1', icon: Heading1, on: (e) => e.isActive('heading', { level: 2 }), set: (e) => void e.chain().focus().clearNodes().setHeading({ level: 2 }).run() },
  { id: 'h3', label: 'Заголовок 2', icon: Heading2, on: (e) => e.isActive('heading', { level: 3 }), set: (e) => void e.chain().focus().clearNodes().setHeading({ level: 3 }).run() },
  { id: 'h4', label: 'Заголовок 3', icon: Heading3, on: (e) => e.isActive('heading', { level: 4 }), set: (e) => void e.chain().focus().clearNodes().setHeading({ level: 4 }).run() },
  { id: 'ul', label: 'Список', icon: List, on: (e) => e.isActive('bulletList'), set: (e) => void e.chain().focus().toggleBulletList().run() },
  { id: 'ol', label: 'Нумерация', icon: ListOrdered, on: (e) => e.isActive('orderedList'), set: (e) => void e.chain().focus().toggleOrderedList().run() },
  { id: 'quote', label: 'Цитата', icon: Quote, on: (e) => e.isActive('blockquote'), set: (e) => void e.chain().focus().toggleBlockquote().run() },
];

/** Виды абзаца в меню «+» ✳ (12.12.2026, просьба владельца продукта: «не работают»): меняют ту строку, у которой
 *  открыли меню, — прежде под ней появлялась пустая, и казалось, что ничего не произошло. Выбранный второй раз —
 *  возвращает обычный абзац. `pos` — начало блока; у списка — его пункта. */
const INSERTS: GutterItem[] = BLOCKS.filter((b) => b.id !== 'p').map(({ id, label, icon, on, set }) => ({
  id,
  label,
  icon,
  turn: (e, at) => {
    // Фото и ролик видом текста не становятся: под ними заводится новая строка.
    const node = e.state.doc.nodeAt(at.pos);
    if (node?.isAtom) e.chain().insertContentAt(at.pos + node.nodeSize, { type: 'paragraph' }).setTextSelection(at.pos + node.nodeSize + 1).run();
    else {
      // Курсор — в конец первой строки блока: `near` находит её на любой вложенности (пункт списка, цитата).
      const inside = TextSelection.near(e.state.doc.resolve(at.pos + 1), 1);
      e.commands.setTextSelection(inside.$from.end());
    }
    if (on(e)) e.chain().focus().clearNodes().run();
    else set(e);
  },
}));

const TEXT = [
  TEXT_COLOR_CLASSES,
  'min-h-64 text-[15.5px] leading-[1.75] break-words text-neutral-700 outline-none max-md:text-[16px]',
  '[&_p]:my-3 [&_h2]:mt-8 [&_h2]:mb-2 [&_h2]:text-[22px] [&_h2]:leading-snug [&_h2]:font-semibold [&_h2]:text-neutral-900 [&_h3]:mt-6 [&_h3]:mb-2 [&_h3]:text-[18px] [&_h3]:font-semibold [&_h3]:text-neutral-900 [&_h4]:mt-5 [&_h4]:mb-1 [&_h4]:font-semibold [&_h4]:text-neutral-900',
  '[&_a]:text-brand-700 [&_a]:underline [&_ul]:my-3 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:my-3 [&_ol]:list-decimal [&_ol]:pl-6 [&_li]:my-1 [&_li_p]:my-0',
  '[&_blockquote]:my-5 [&_blockquote]:border-l-4 [&_blockquote]:border-brand-500 [&_blockquote]:pl-4 [&_img]:my-5 [&_img]:h-auto [&_img]:max-w-full [&_img]:rounded-2xl [&_iframe]:pointer-events-none [&_iframe]:my-5 [&_iframe]:aspect-video [&_iframe]:w-full [&_iframe]:rounded-2xl [&_iframe]:border-0 [&_.ProseMirror-selectednode]:outline-3 [&_.ProseMirror-selectednode]:outline-brand-400',
  '[&_table]:my-5 [&_table]:w-full [&_table]:border-collapse [&_table]:text-[14px] [&_td]:border [&_td]:border-neutral-200 [&_td]:px-3 [&_td]:py-1.5 [&_th]:border [&_th]:border-neutral-200 [&_th]:bg-neutral-50 [&_th]:px-3 [&_th]:py-1.5',
  '[&_p.is-editor-empty:first-child]:before:pointer-events-none [&_p.is-editor-empty:first-child]:before:float-left [&_p.is-editor-empty:first-child]:before:h-0 [&_p.is-editor-empty:first-child]:before:text-neutral-400 [&_p.is-editor-empty:first-child]:before:content-[attr(data-placeholder)]',
].join(' ');

export function RichText({ initial, onChange, placeholder, label, testId, onComment, onImage }: {
  /** HTML при открытии; дальше текст ведёт сам редактор. */
  initial: string;
  /** Текст изменил человек: само открытие старого текста правкой не считается. */
  onChange: (html: string) => void;
  placeholder: string;
  label: string;
  testId: string;
  /** «Комментарий» в панели — выделенный текст. */
  onComment?: (quote: string) => void;
  /** Загрузить картинку и вернуть её адрес; картинки выбирают, бросают в текст или вставляют из буфера. */
  onImage: (file: File) => Promise<string>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Обработчики ProseMirror создаются один раз — до последней загрузки добираются через ссылку.
  const upload = useRef<(files: File[], at?: number | { from: number; to: number }) => void>(() => {});
  const video = useRef<(id: string) => void>(() => {});
  const images = (list: FileList | null | undefined) => [...(list ?? [])].filter((f) => f.type.startsWith('image/'));
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({ heading: { levels: [2, 3, 4] }, codeBlock: false, code: false, link: { openOnClick: false, autolink: true, defaultProtocol: 'https' } }),
      Image,
      Youtube,
      TextColorMark,
      TableKit,
      Subscript,
      Superscript,
      Placeholder.configure({ placeholder }),
    ],
    content: initial,
    editorProps: {
      attributes: { class: TEXT, 'aria-label': label, 'data-testid': testId },
      handlePaste: (view, e) => {
        const files = images(e.clipboardData?.files);
        if (files.length) {
          upload.current(files);
          return true;
        }
        // Ссылка на ролик, вставленная на пустую строку, становится роликом; внутри текста остаётся ссылкой.
        const text = e.clipboardData?.getData('text/plain').trim() ?? '';
        const id = /^https?:\/\/\S+$/i.test(text) ? parseYoutubeId(text) : null;
        const { $from, empty } = view.state.selection;
        if (!id || !empty || $from.parent.type.name !== 'paragraph' || $from.parent.content.size) return false;
        video.current(id);
        return true;
      },
      handleDrop: (view, e, _slice, moved) => {
        const files = moved ? [] : images(e.dataTransfer?.files);
        if (files.length) upload.current(files, view.posAtCoords({ left: e.clientX, top: e.clientY })?.pos);
        return files.length > 0;
      },
    },
    onUpdate: ({ editor: e }) => onChange(e.isEmpty ? '' : e.getHTML()),
  });
  useEffect(() => {
    upload.current = async (files, at) => {
      if (!editor) return;
      setBusy(true);
      setError(null);
      try {
        // Сначала загрузить все, потом вставить разом: порядок — как выбрали.
        const urls: string[] = [];
        for (const f of files) urls.push(await onImage(f));
        insertMedia(editor, urls.map((src) => ({ type: 'image', attrs: { src } })), typeof at === 'number' ? { from: at, to: at } : at);
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setBusy(false);
      }
    };
    video.current = (id) => editor && insertMedia(editor, [{ type: 'youtube', attrs: { id } }]);
  }, [editor, onImage]);
  if (!editor) return <div className="min-h-64" aria-hidden />;
  return (
    <>
      <Toolbar editor={editor} onComment={onComment} />
      <BlockGutter editor={editor} items={INSERTS} onFiles={(files, at) => upload.current(files, at)}>
        <EditorContent editor={editor} />
      </BlockGutter>
      {(busy || error) && (
        <p className={`m-0 mt-2 text-[13px] ${error ? 'text-red-600' : 'text-neutral-500'}`} role={error ? 'alert' : 'status'} data-testid={error ? 'text-image-error' : 'text-image-busy'}>
          {error ?? 'Загружается…'}
        </p>
      )}
    </>
  );
}

function Tool({ icon: Icon, label, on, onPress, testId }: { icon: LucideIcon; label: string; on?: boolean; onPress: () => void; testId?: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={on}
      // Нажатие не должно снимать выделение в тексте.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onPress}
      className={`flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border-0 p-0 ${on ? 'bg-neutral-100 text-neutral-900' : 'bg-transparent text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900'}`}
      data-testid={testId}
    >
      <Icon size={16} />
    </button>
  );
}

const Split = () => <span className="mx-1 h-5 w-px shrink-0 bg-neutral-200" aria-hidden />;

function Toolbar({ editor, onComment }: { editor: Editor; onComment?: (quote: string) => void }) {
  const [link, setLink] = useState<string | null>(null);
  const [palette, setPalette] = useState(false);
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      block: BLOCKS.find((b) => b.id !== 'p' && b.on(e))?.id ?? 'p',
      bold: e.isActive('bold'),
      italic: e.isActive('italic'),
      underline: e.isActive('underline'),
      strike: e.isActive('strike'),
      link: e.isActive('link'),
      color: (e.getAttributes('textColor').color as string | undefined) ?? null,
    }),
  });
  const block = BLOCKS.find((b) => b.id === state.block)!;
  const shell = (children: ReactNode) => (
    <div className="flex items-center gap-0.5 rounded-2xl bg-white p-1.5 shadow-[0_10px_30px_color-mix(in_srgb,var(--color-brand-950)_16%,transparent)] ring-1 ring-neutral-200" role="toolbar" aria-label="Форматирование" data-testid="text-toolbar">
      {children}
    </div>
  );
  const saveLink = () => {
    const url = (link ?? '').trim();
    const chain = editor.chain().focus().extendMarkRange('link');
    if (url) chain.setLink({ href: /^(https?:|mailto:|\/)/i.test(url) ? url : 'https://' + url }).run();
    else chain.unsetLink().run();
    setLink(null);
  };
  return (
    <BubbleMenu editor={editor} options={{ placement: 'top', offset: 10, onHide: () => {
          setLink(null);
          setPalette(false);
        } }} className="z-30">
      {link !== null
        ? shell(
            <>
              <input
                autoFocus
                value={link}
                onChange={(e) => setLink(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    saveLink();
                  }
                  if (e.key === 'Escape') setLink(null);
                }}
                placeholder="https://"
                aria-label="Адрес ссылки"
                className="h-8 w-64 border-0 bg-transparent px-2 font-[inherit] text-[13.5px] text-neutral-900 outline-none placeholder:text-neutral-400"
                data-testid="text-link-input"
              />
              <Tool icon={Check} label="Готово" onPress={saveLink} testId="text-link-save" />
              {state.link && (
                <Tool
                  icon={Unlink}
                  label="Убрать ссылку"
                  onPress={() => {
                    editor.chain().focus().extendMarkRange('link').unsetLink().run();
                    setLink(null);
                  }}
                />
              )}
            </>,
          )
        : palette
          ? shell(
              // Набор из брендбука; первый — обычный цвет текста.
              <>
                {[{ id: null, label: 'Обычный', swatch: 'bg-neutral-700' }, ...TEXT_COLORS].map((c) => (
                  <button
                    key={c.id ?? 'none'}
                    type="button"
                    aria-label={c.label}
                    title={c.label}
                    aria-pressed={state.color === c.id}
                    // Нажатие не забирает фокус: выделение в тексте остаётся видимым.
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      const chain = editor.chain().focus();
                      if (c.id) chain.setMark('textColor', { color: c.id }).run();
                      else chain.unsetMark('textColor').run();
                      setPalette(false);
                    }}
                    className="flex size-8 cursor-pointer items-center justify-center rounded-lg border-0 bg-transparent p-0 hover:bg-neutral-100"
                    data-testid={'text-color-' + (c.id ?? 'none')}
                  >
                    <span className={`size-5 rounded-full ${c.swatch} ${state.color === c.id ? 'ring-2 ring-neutral-900 ring-offset-2' : ''}`} />
                  </button>
                ))}
              </>,
            )
          : shell(
            <>
              <Dropdown>
                <Dropdown.Trigger aria-label="Вид абзаца" className="flex h-8 cursor-pointer items-center gap-1 rounded-lg px-2 text-neutral-700 hover:bg-neutral-100" data-testid="text-block">
                  <block.icon size={16} />
                  <ChevronDown size={13} />
                </Dropdown.Trigger>
                <Dropdown.Popover placement="bottom start" className="rounded-2xl">
                  <Dropdown.Menu aria-label="Вид абзаца" selectionMode="single" selectedKeys={[block.id]} onAction={(key) => BLOCKS.find((b) => b.id === key)?.set(editor)}>
                    {BLOCKS.map((b) => (
                      <Dropdown.Item key={b.id} id={b.id} textValue={b.label} className="rounded-xl" data-testid={'text-block-' + b.id}>
                        <b.icon size={16} />
                        <Label>{b.label}</Label>
                      </Dropdown.Item>
                    ))}
                  </Dropdown.Menu>
                </Dropdown.Popover>
              </Dropdown>
              <Split />
              <Tool icon={Bold} label="Жирный" on={state.bold} onPress={() => editor.chain().focus().toggleBold().run()} testId="text-bold" />
              <Tool icon={Italic} label="Курсив" on={state.italic} onPress={() => editor.chain().focus().toggleItalic().run()} />
              <Tool icon={Underline} label="Подчёркнутый" on={state.underline} onPress={() => editor.chain().focus().toggleUnderline().run()} />
              <Tool icon={Strikethrough} label="Зачёркнутый" on={state.strike} onPress={() => editor.chain().focus().toggleStrike().run()} />
              <button
                type="button"
                aria-label="Цвет текста"
                title="Цвет текста"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setPalette(true)}
                className="flex size-8 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg border-0 bg-transparent p-0 font-[inherit] text-[14px] leading-none font-semibold text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
                data-testid="text-color"
              >
                A
                <span className={`h-[3px] w-4 rounded-full ${TEXT_COLORS.find((c) => c.id === state.color)?.swatch ?? 'bg-neutral-700'}`} />
              </button>
              <Split />
              <Tool icon={Link2} label="Ссылка" on={state.link} onPress={() => setLink((editor.getAttributes('link').href as string | undefined) ?? '')} testId="text-link" />
              {onComment && (
                <Tool
                  icon={MessageSquareText}
                  label="Комментарий"
                  onPress={() => {
                    const { from, to } = editor.state.selection;
                    onComment(editor.state.doc.textBetween(from, to, ' ').trim());
                  }}
                  testId="text-comment"
                />
              )}
            </>,
          )}
    </BubbleMenu>
  );
}
