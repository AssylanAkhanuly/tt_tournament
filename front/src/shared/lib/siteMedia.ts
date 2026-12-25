import type { Division } from './divisions';

/* Документы и галерея сайта ✳ (03.12.2026, «ТЗ новый сайт» — «Документы», «Галерея»; SITE.md «Документы и
   галерея»). Общее для сервера и экранов: категории документов, форматы файлов, разбор ссылки YouTube, размер
   файла словами. Без зависимостей — модуль читают и ручки, и браузер, и команда переноса. */

/** Категории документов ✳ 25.12.2026 — ровно список структуры сайта федерации от 19.12.2026 («Документы»), её же словами, и «Другое» для того,
 *  что в него не ложится; «Приказы» и «Отчёты» из ТЗ сайта сняты (миграция 0029). Ключи — те же, что в ограничении
 *  `site_document_category_check`. */
export const DOCUMENT_CATEGORIES = [
  ['charter', 'Устав'],
  ['regulations', 'Регламенты'],
  ['competition_rules', 'Положения о соревнованиях'],
  ['protocols', 'Протоколы'],
  ['antidoping', 'Антидопинговые документы'],
  ['accreditation', 'Документы по аккредитации'],
  ['methodical', 'Методические материалы'],
  ['other', 'Другое'],
] as const;

export type DocumentCategory = (typeof DOCUMENT_CATEGORIES)[number][0];

export const DOCUMENT_CATEGORY_LABEL = Object.fromEntries(DOCUMENT_CATEGORIES) as Record<DocumentCategory, string>;

export const isDocumentCategory = (v: unknown): v is DocumentCategory => typeof v === 'string' && v in DOCUMENT_CATEGORY_LABEL;

/** Документы каждой команды — своей страницей ✳ 25.12.2026 (просьба владельца продукта: «отдельными страницами, как меню спортсменов»,
 *  «там только основная, пара, сурдо»): `/documents/main`, `/documents/para`, `/documents/deaf`; все вместе — `/documents`. Категории —
 *  папки внутри страницы (`?category=`). */
export const documentsHref = (division: Division | null): string => (division ? `/documents/${division}` : '/documents');

/** Форматы документов — ровно список ТЗ сайта: PDF, DOC, DOCX, XLS, XLSX. */
export const DOCUMENT_EXTENSIONS = ['.pdf', '.doc', '.docx', '.xls', '.xlsx'] as const;

/** Формат файла по имени или адресу: `Положение.PDF` → `PDF`; чужое — пусто. */
export function fileFormat(name: string): string {
  const m = /\.([a-z0-9]{2,5})(?:$|[?#])/i.exec(name.trim());
  return m ? m[1].toUpperCase() : '';
}

/** Размер словами: «850 КБ», «2,4 МБ»; неизвестен (перенесённый файл) — пусто. */
export function fileSizeLabel(bytes: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} МБ`;
}

/** Id ролика YouTube из ссылки любого вида: `watch?v=`, `youtu.be/`, `shorts/`, `embed/`, `live/`, `v/`, а
 *  также сам id. Не ролик YouTube — `null`. Id — 11 знаков `[A-Za-z0-9_-]`. */
export function parseYoutubeId(input: string): string | null {
  const raw = input.trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(raw)) return raw;
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase().replace(/^(www|m|music)\./, '');
  const ok = (id: string | null | undefined) => (id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null);
  if (host === 'youtu.be') return ok(url.pathname.split('/')[1]);
  if (host !== 'youtube.com' && host !== 'youtube-nocookie.com') return null;
  if (url.pathname === '/watch') return ok(url.searchParams.get('v'));
  const [, kind, id] = url.pathname.split('/');
  return ['shorts', 'embed', 'live', 'v'].includes(kind) ? ok(id) : null;
}

/** Встраивание без куки YouTube до нажатия «смотреть» (`youtube-nocookie.com`). */
export const youtubeEmbedUrl = (id: string, autoplay = false) => `https://www.youtube-nocookie.com/embed/${id}${autoplay ? '?autoplay=1' : ''}`;
export const youtubeWatchUrl = (id: string) => `https://www.youtube.com/watch?v=${id}`;
/** Кадр-обложка ролика — с серверов картинок YouTube (без скриптов и куки). */
export const youtubeThumbUrl = (id: string) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
