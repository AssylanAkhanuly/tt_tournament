/* Раздел «Документы» сайта ✳ (03.12.2026, «ТЗ новый сайт» — «Документы»: отбор по категории и году, дата,
   поиск, скачивание, история замены; SITE.md «Документы и галерея»). Отбор — ссылками (`?category=&year=&q=`),
   страница работает и без скриптов. Данные — с сервера готовыми (`app/(site)/documents`). */

import { ChevronDown, Download, Search } from "lucide-react";
import Link from "next/link";

import type { DocumentItem, DocumentsPage } from "@/server/site/documents";
import {
  DOCUMENT_CATEGORY_LABEL,
  fileSizeLabel,
  type DocumentCategory,
} from "@/shared/lib/siteMedia";

import { newsDate } from "./format";
import { SiteBand, SiteFrame } from "./SiteFrame";

export type DocumentsFilter = {
  category: DocumentCategory | null;
  year: number | null;
  q: string;
};

const hrefOf = (f: DocumentsFilter) => {
  const p = new URLSearchParams();
  if (f.category) p.set("category", f.category);
  if (f.year) p.set("year", String(f.year));
  if (f.q) p.set("q", f.q);
  const s = p.toString();
  return "/documents" + (s ? "?" + s : "");
};

/** Плашка формата: цвет различает вид файла (шкала `qtt-*` — для видов и состояний). */
const FORMAT_TONE: Record<string, string> = {
  PDF: "bg-qtt-coral text-white",
  DOC: "bg-brand-600 text-white",
  DOCX: "bg-brand-600 text-white",
  XLS: "bg-qtt-teal text-white",
  XLSX: "bg-qtt-teal text-white",
};

function Chip({
  href,
  active,
  children,
  testId,
}: {
  href: string;
  active: boolean;
  children: React.ReactNode;
  testId: string;
}) {
  return (
    <Link
      href={href}
      scroll={false}
      aria-current={active ? "true" : undefined}
      className={`inline-flex h-9 shrink-0 items-center border px-3.5 text-sm font-medium transition-colors ${
        active
          ? "border-brand-600 bg-brand-600 text-white"
          : "border-neutral-200 bg-white text-neutral-700 hover:border-brand-400 hover:text-brand-600"
      }`}
      data-testid={testId}
      data-active={String(active)}
    >
      {children}
    </Link>
  );
}

function DocumentRow({ d }: { d: DocumentItem }) {
  const meta = [
    DOCUMENT_CATEGORY_LABEL[d.category],
    newsDate(d.publishedOn),
    fileSizeLabel(d.size),
  ].filter(Boolean);
  return (
    <li
      className="flex items-start gap-4 border-b border-neutral-200 py-5 last:border-b-0 sm:gap-5"
      data-testid="doc-item"
      data-category={d.category}
      data-year={d.year ?? ""}
    >
      <span
        className={`flex h-12 w-11 shrink-0 items-center justify-center text-[11px] font-bold tracking-wide ${FORMAT_TONE[d.format] ?? "bg-neutral-500 text-white"}`}
        aria-hidden
      >
        {d.format || "FILE"}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-3 sm:flex-row sm:items-start sm:gap-5">
        <div className="min-w-0 flex-1">
          <p
            className="m-0 font-semibold leading-snug text-neutral-900 break-words"
            data-testid="doc-item-title"
          >
            {d.title}
          </p>
          <p
            className="m-0 mt-1 text-sm text-neutral-500"
            data-testid="doc-item-meta"
          >
            {meta.join(" · ")}
          </p>
          {d.versions.length > 0 && (
            <details
              className="group mt-2 text-sm"
              data-testid="doc-item-history"
            >
              <summary className="inline-flex cursor-pointer list-none items-center gap-1 font-medium text-brand-600 [&::-webkit-details-marker]:hidden">
                Прежние версии · {d.versions.length}
                <ChevronDown
                  className="size-4 transition-transform group-open:rotate-180"
                  aria-hidden
                />
              </summary>
              <ul className="m-0 mt-2 list-none border-l-2 border-neutral-200 p-0 pl-3">
                {d.versions.map((v) => (
                  <li
                    key={v.id}
                    className="flex flex-wrap items-center gap-x-3 gap-y-0.5 py-1 text-neutral-600"
                    data-testid="doc-item-version"
                  >
                    {v.url ? (
                      <a
                        href={v.url}
                        className="min-w-0 break-all text-neutral-700 underline-offset-2 hover:text-brand-600 hover:underline"
                        data-testid="doc-item-version-link"
                      >
                        {v.fileName || v.format}
                      </a>
                    ) : (
                      <span>{v.fileName}</span>
                    )}
                    <span className="text-neutral-400 tabular-nums">
                      до {newsDate(v.replacedAt.slice(0, 10))}
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
        {d.url && (
          <a
            href={d.url}
            className="inline-flex h-10 shrink-0 items-center gap-2 self-start border border-brand-600 px-4 text-sm font-semibold text-brand-600 transition-colors hover:bg-brand-600 hover:text-white"
            data-testid="doc-item-download"
          >
            <Download className="size-4" aria-hidden /> Скачать
          </a>
        )}
      </div>
    </li>
  );
}

export function DocumentsView({
  page,
  filter,
}: {
  page: DocumentsPage;
  filter: DocumentsFilter;
}) {
  const filtered = !!(filter.category || filter.year || filter.q);
  return (
    <SiteFrame testId="site-documents">
      <SiteBand title="Документы">
        <form
          action="/documents"
          method="get"
          role="search"
          className="mt-2 flex max-w-xl items-center gap-2 border border-white/20 bg-white/5 px-3 focus-within:border-brand-400"
        >
          {filter.category && (
            <input type="hidden" name="category" value={filter.category} />
          )}
          {filter.year && (
            <input type="hidden" name="year" value={filter.year} />
          )}
          <Search className="size-4 shrink-0 text-white/60" aria-hidden />
          <input
            name="q"
            defaultValue={filter.q}
            placeholder="Поиск по названию"
            aria-label="Поиск по названию"
            className="h-11 min-w-0 flex-1 border-0 bg-transparent text-white outline-none placeholder:text-white/50"
            data-testid="docs-search-input"
          />
        </form>
      </SiteBand>
      <div className="mx-auto max-w-7xl px-4 py-10 md:px-8 md:py-14">
        {(page.categories.length > 1 || page.years.length > 1 || filtered) && (
          <div className="flex flex-col gap-3" data-testid="docs-filters">
            <nav
              aria-label="Категория"
              className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0"
            >
              <Chip
                href={hrefOf({ ...filter, category: null })}
                active={!filter.category}
                testId="docs-category-all"
              >
                Все
              </Chip>
              {page.categories.map((c) => (
                <Chip
                  key={c}
                  href={hrefOf({ ...filter, category: c })}
                  active={filter.category === c}
                  testId={"docs-category-" + c}
                >
                  {DOCUMENT_CATEGORY_LABEL[c]}
                </Chip>
              ))}
            </nav>
            <nav
              aria-label="Год"
              className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0"
            >
              <Chip
                href={hrefOf({ ...filter, year: null })}
                active={!filter.year}
                testId="docs-year-all"
              >
                Все годы
              </Chip>
              {page.years.map((y) => (
                <Chip
                  key={y}
                  href={hrefOf({ ...filter, year: y })}
                  active={filter.year === y}
                  testId={"docs-year-" + y}
                >
                  {y}
                </Chip>
              ))}
            </nav>
          </div>
        )}
        {page.documents.length ? (
          <ul className="m-0 mt-6 list-none p-0" data-testid="docs-list">
            {page.documents.map((d) => (
              <DocumentRow key={d.id} d={d} />
            ))}
          </ul>
        ) : (
          <p
            className="mt-6 border border-dashed border-neutral-300 px-6 py-10 text-center text-neutral-500"
            data-testid="docs-empty"
          >
            {filtered ? "По отбору документов нет" : "Документов пока нет"}
          </p>
        )}
      </div>
    </SiteFrame>
  );
}
