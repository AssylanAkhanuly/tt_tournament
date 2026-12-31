/* Папка и значок файла ✳ (12.12.2026, образец владельца продукта — «Documents» из DrewHub, Pinterest,
   pinterest.com/pin/1108800370779769885): одни и те же на сайте (`/documents`) и в кабинете администратора
   (`/dashboard/site/documents`). Папка — категория документов: значок в цветном круге, название, число документов и
   общий размер. Без состояния и данных: нажатие и ссылку даёт вызывающий. */

import { Award, BadgeCheck, BookOpen, Files, FileSpreadsheet, FileText, Folder, Gavel, ScrollText, ShieldCheck, Trophy, type LucideIcon } from 'lucide-react';

import { T } from '@/shared/i18n/Site';
import { DOCUMENT_CATEGORY_LABEL, fileSizeLabel, type DocumentCategory } from '@/shared/lib/siteMedia';

/** Круг значка: подложка — светлая доля цвета шкалы `qtt-*`, знак — сам цвет. */
const TONE = {
  coral: 'text-qtt-coral bg-[color-mix(in_srgb,var(--color-qtt-coral)_24%,transparent)]',
  blue: 'text-brand-600 bg-[color-mix(in_srgb,var(--color-brand-600)_18%,transparent)]',
  teal: 'text-qtt-teal bg-[color-mix(in_srgb,var(--color-qtt-teal)_28%,transparent)]',
  violet: 'text-qtt-violet bg-[color-mix(in_srgb,var(--color-qtt-violet)_24%,transparent)]',
  sky: 'text-brand-500 bg-[color-mix(in_srgb,var(--color-brand-500)_28%,transparent)]',
  grey: 'text-neutral-500 bg-neutral-100',
} as const;
type Tone = keyof typeof TONE;

const CATEGORY: Record<DocumentCategory, { icon: LucideIcon; tone: Tone }> = {
  charter: { icon: ScrollText, tone: 'blue' },
  regulations: { icon: Gavel, tone: 'sky' },
  competition_rules: { icon: Trophy, tone: 'coral' },
  protocols: { icon: BadgeCheck, tone: 'teal' },
  antidoping: { icon: ShieldCheck, tone: 'teal' },
  accreditation: { icon: Award, tone: 'coral' },
  methodical: { icon: BookOpen, tone: 'violet' },
  other: { icon: Folder, tone: 'grey' },
};

const FORMAT: Record<string, { icon: LucideIcon; tone: Tone }> = {
  PDF: { icon: FileText, tone: 'coral' },
  DOC: { icon: FileText, tone: 'blue' },
  DOCX: { icon: FileText, tone: 'blue' },
  XLS: { icon: FileSpreadsheet, tone: 'teal' },
  XLSX: { icon: FileSpreadsheet, tone: 'teal' },
};

const ROUND = 'flex shrink-0 items-center justify-center rounded-full';

/** Значок файла по формату: PDF — коралловый, Word — синий, Excel — бирюзовый. */
export function FileBadge({ format, className = 'size-11' }: { format: string; className?: string }) {
  const { icon: Icon, tone } = FORMAT[format] ?? { icon: FileText, tone: 'grey' as const };
  return (
    <span className={`${ROUND} ${TONE[tone]} ${className}`} aria-hidden>
      <Icon className="size-[45%]" />
    </span>
  );
}

/** «PDF · 2,4 МБ»; размер перенесённого со старого сайта файла неизвестен — только формат. */
export const fileLabel = (format: string, size: number) => [format, fileSizeLabel(size)].filter(Boolean).join(' · ');

export type DocumentFolder = { category: DocumentCategory; count: number; size: number };
/** Карточка полосы папок на сайте: папка или «Все» — их сумма. */
export type FolderCard = Omit<DocumentFolder, 'category'> & { category: DocumentCategory | 'all' };

const forms: Partial<Record<Intl.LDMLPluralRule, string>> = { one: 'документ', few: 'документа' };
const plural = new Intl.PluralRules('ru-RU');

/** Рамка карточки папки — на ссылку или кнопку; выбранная обведена. */
export const folderClass = (on: boolean) =>
  `flex flex-col gap-4 rounded-2xl bg-white p-4 text-left transition-shadow md:p-5 ${
    on ? 'ring-2 ring-neutral-900 ring-inset' : 'ring-1 ring-neutral-200 ring-inset hover:shadow-[0_8px_24px_color-mix(in_srgb,var(--color-brand-950)_9%,transparent)]'
  }`;

/** Содержимое карточки папки. */
export function FolderBody({ folder }: { folder: FolderCard }) {
  const { icon: Icon, tone } = folder.category === 'all' ? { icon: Files, tone: 'blue' as const } : CATEGORY[folder.category];
  return (
    <>
      <span className={`${ROUND} size-10 ${TONE[tone]}`} aria-hidden>
        <Icon className="size-5" />
      </span>
      <span className="min-w-0">
        <span className="block text-[0.9375rem] leading-snug font-semibold text-neutral-900"><T>{folder.category === 'all' ? 'Все' : DOCUMENT_CATEGORY_LABEL[folder.category]}</T></span>
        <span className="mt-1 block text-[0.8125rem] text-neutral-500 tabular-nums">
          <T>{[`${folder.count} ${forms[plural.select(folder.count)] ?? 'документов'}`, fileSizeLabel(folder.size)].filter(Boolean).join(' · ')}</T>
        </span>
      </span>
    </>
  );
}
