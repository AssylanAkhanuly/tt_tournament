'use client';

/* «О новости» сбоку от редактора ✳ (12.12.2026, образец владельца продукта — карточка справа на «CMS edit page» Untitled
   UI, pinterest.com/pin/569494315405451101). Карточка во всю высоту колонки, прокручивается внутри себя. Сверху во всю
   ширину, без полей и скруглений, обложка новости и на ней «Изменить обложку» и «Обрезать» (`CoverCrop`), на её нижнем крае — снимок
   автора с галочкой у опубликованной; имя, три числа новости — читатели, минуты чтения, комментарии, — значками дата
   публикации, «Копировать ссылку» и «На сайте»; ниже — другие новости автора. Через точечные линии. */

import { Button, Calendar, I18nProvider, Popover, ToggleButton, ToggleButtonGroup, Tooltip } from '@heroui/react';
import { parseDate } from '@internationalized/date';
import { BadgeCheck, BookOpenText, CalendarDays, Check, ChevronRight, Crop, ExternalLink, Eye, ImagePlus, Link2, MessageSquareText, Newspaper } from 'lucide-react';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';

import { type AuthorCard, type CoverSize, type NewsItem } from '@/entities/news';
import { PersonAvatar } from '@/shared/ui/PersonAvatar';

const ddmmyyyy = (iso: string) => iso.split('-').reverse().join('.');
/** Слов в минуту — как у «N мин чтения» на сайте (`server/site/news.ts`). */
const WPM = 180;

const Dots = () => <span className="block h-0.5 bg-[radial-gradient(circle,var(--color-neutral-300)_1px,transparent_1.2px)] bg-[size:7px_2px]" aria-hidden />;

function Stat({ label, icon, value, testId }: { label: string; icon: ReactNode; value: string; testId: string }) {
  return (
    <div className="min-w-0 border-l border-neutral-200 px-1 text-center first:border-0">
      <dt className="truncate text-[12px] font-medium text-neutral-500">{label}</dt>
      <dd className="m-0 mt-1 flex items-center justify-center gap-1.5 text-[15px] font-semibold text-neutral-900 tabular-nums [&_svg]:size-4 [&_svg]:text-neutral-400" data-testid={testId}>
        {icon}
        {value}
      </dd>
    </div>
  );
}

/** Широкие, поровну на всю строку ✳ 12.12.2026, просьба владельца продукта. */
const ICON_BUTTON = 'flex h-11 min-w-0 flex-1 cursor-pointer items-center justify-center rounded-xl border border-neutral-200 bg-transparent p-0 text-neutral-900 hover:bg-neutral-50';

/** Дата публикации: значок открывает календарь, сама дата — в его подсказке. */
function PublishDate({ value, onChange }: { value: string; onChange: (iso: string) => void }) {
  const [open, setOpen] = useState(false);
  const label = 'Дата публикации' + (value ? ': ' + ddmmyyyy(value) : '');
  return (
    <I18nProvider locale="ru-RU">
      <Popover isOpen={open} onOpenChange={setOpen}>
        <Popover.Trigger className={ICON_BUTTON} aria-label={label} data-testid="news-field-date" data-date={value}>
          {/* `title` — на значке: сам `Popover.Trigger` его не передаёт. */}
          <span title={label} className="flex size-full items-center justify-center">
            <CalendarDays size={18} />
          </span>
        </Popover.Trigger>
        <Popover.Content placement="bottom start" className="rounded-2xl">
          <Popover.Dialog className="p-3" aria-label="Дата публикации">
            <Calendar
              aria-label="Дата публикации"
              value={value ? parseDate(value) : null}
              onChange={(d) => {
                onChange(d.toString());
                setOpen(false);
              }}
            >
              <Calendar.Header>
                <Calendar.Heading />
                <Calendar.NavButton slot="previous" />
                <Calendar.NavButton slot="next" />
              </Calendar.Header>
              <Calendar.Grid>
                <Calendar.GridHeader>{(d) => <Calendar.HeaderCell>{d}</Calendar.HeaderCell>}</Calendar.GridHeader>
                <Calendar.GridBody>{(date) => <Calendar.Cell date={date} />}</Calendar.GridBody>
              </Calendar.Grid>
            </Calendar>
          </Popover.Dialog>
        </Popover.Content>
      </Popover>
    </I18nProvider>
  );
}

const COVER_BUTTON = 'flex h-8 cursor-pointer items-center gap-1.5 rounded-full border-0 bg-white/90 px-3 font-[inherit] text-[13px] font-medium text-neutral-900 shadow-sm backdrop-blur-sm hover:bg-white';
const COVER_SIZES: [CoverSize, string][] = [['full', 'Большая'], ['medium', 'Средняя'], ['small', 'Маленькая']];

export function NewsAside({ item, card, author, avatar, publishedOn, onDate, dateError, body, cover, comments, onPickCover, onCropCover, coverSize, onCoverSize }: {
  item: NewsItem | null;
  card: AuthorCard | null;
  author: string;
  avatar: string | null;
  publishedOn: string;
  onDate: (iso: string) => void;
  dateError?: string;
  body: string;
  cover: string | null;
  comments: number;
  onPickCover: () => void;
  onCropCover: () => void;
  coverSize: CoverSize;
  onCoverSize: (s: CoverSize) => void;
}) {
  const [copied, setCopied] = useState(false);
  const live = !!item?.isPublished;
  const words = body.replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').split(/\s+/).filter(Boolean).length;
  const copy = async () => {
    if (!item) return;
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/news/${item.slug}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Буфер закрыт браузером (страница не по https) — адрес берут со ссылки «На сайте».
    }
  };
  return (
    <section className="min-h-0 flex-1 overflow-y-auto rounded-3xl bg-white [scrollbar-width:none] max-md:flex-none max-md:overflow-hidden" aria-label="О новости" data-testid="news-about">
      <div className="relative aspect-[5/2] bg-[linear-gradient(120deg,var(--color-sky-800),var(--color-sky-950))]">
        {cover ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element -- обложка из хранилища или со старого сайта */}
            <img src={cover} alt="" className="size-full object-cover" data-testid="news-cover" />
            <span className="absolute top-3 right-3 flex gap-1.5">
              <button type="button" onClick={onCropCover} className={COVER_BUTTON} data-testid="news-cover-crop">
                <Crop size={15} aria-hidden /> Обрезать
              </button>
              <button type="button" onClick={onPickCover} className={COVER_BUTTON} data-testid="news-cover-pick">
                <ImagePlus size={15} aria-hidden /> Изменить обложку
              </button>
            </span>
          </>
        ) : (
          <button type="button" onClick={onPickCover} className="flex size-full cursor-pointer flex-col items-center justify-center gap-1 border-0 bg-transparent font-[inherit] text-[13px] font-medium text-white/75 hover:text-yellow-400" data-testid="news-cover-pick">
            <ImagePlus size={20} aria-hidden />
            Обложка: JPG, PNG, WebP
          </button>
        )}
      </div>
      <div className="px-4 pb-3">
        <div className="flex items-start justify-between">
          <span className="relative -mt-9 block size-[4.75rem] rounded-full bg-white p-1 shadow-[0_6px_18px_color-mix(in_srgb,var(--color-brand-950)_14%,transparent)] [&_[data-testid=person-avatar]]:size-full [&_[data-testid=person-avatar]]:rounded-full [&_[data-testid=person-avatar]>*]:rounded-full">
            <PersonAvatar name={author} src={avatar} size="lg" />
            {live && <BadgeCheck className="absolute -right-0.5 bottom-0 size-6 fill-brand-500 text-white" aria-label="Опубликовано" data-testid="news-live-badge" />}
          </span>
        </div>
        <h2 className="m-0 mt-3 truncate text-[17px] leading-tight font-semibold text-neutral-900" data-testid="news-author">
          {author}
        </h2>
        <p className="m-0 mt-1.5 text-[13.5px] text-neutral-500">Автор</p>
        {/* Числа самой новости, а не автора ✳ 12.12.2026, просьба владельца продукта. */}
        <dl className="m-0 mt-4 grid grid-cols-3">
          <Stat label="Читатели" icon={<Eye />} value={(item?.readers ?? 0).toLocaleString('ru-RU')} testId="news-readers" />
          <Stat label="Чтение" icon={<BookOpenText />} value={`${Math.max(1, Math.round(words / WPM))} мин`} testId="news-read-time" />
          <Stat label="Комментарии" icon={<MessageSquareText />} value={comments.toLocaleString('ru-RU')} testId="news-comments-total" />
        </dl>
        {cover && (
          <div className="mt-4 flex flex-col gap-2">
            <span className="text-[13px] text-neutral-500">Размер обложки</span>
            <ToggleButtonGroup
              size="sm"
              aria-label="Размер обложки"
              selectionMode="single"
              disallowEmptySelection
              selectedKeys={[coverSize]}
              onSelectionChange={(keys) => onCoverSize([...keys][0] as CoverSize)}
              className="w-full [&>*]:flex-1"
            >
              {COVER_SIZES.map(([id, label]) => (
                <ToggleButton key={id} id={id} data-testid={'news-cover-size-' + id}>
                  {label}
                </ToggleButton>
              ))}
            </ToggleButtonGroup>
          </div>
        )}
        {/* Значками, подпись — подсказкой ✳ 12.12.2026, просьба владельца продукта. */}
        <div className="mt-4 flex gap-2">
          <PublishDate value={publishedOn} onChange={onDate} />
          {item && (
            <Tooltip delay={150} closeDelay={0}>
              <Button isIconOnly variant="outline" aria-label="Копировать ссылку" className="h-11 w-auto min-w-0 flex-1 rounded-xl border-neutral-200" isDisabled={!live} onPress={() => void copy()} data-testid="news-copy-link">
                {copied ? <Check size={16} className="text-qtt-teal" /> : <Link2 size={18} />}
              </Button>
              <Tooltip.Content placement="bottom" offset={8}>{copied ? 'Скопировано' : 'Копировать ссылку'}</Tooltip.Content>
            </Tooltip>
          )}
          {item && live && (
            // Ссылкой, а не кнопкой: её открывают в новой вкладке и копируют.
            <a href={'/news/' + item.slug} target="_blank" rel="noreferrer" aria-label="На сайте" title="На сайте" className={ICON_BUTTON} data-testid="news-open-site">
              <ExternalLink size={18} />
            </a>
          )}
        </div>
        {dateError && <p className="m-0 mt-1.5 text-[12px] text-red-600">{dateError}</p>}
        {!!card?.others.length && (
          <>
            <h3 className="m-0 mt-6 mb-3 text-[14px] font-semibold text-neutral-900">Другие новости</h3>
            <ul className="m-0 list-none p-0" data-testid="news-others">
              {card.others.map((o) => (
                <li key={o.id}>
                  <Dots />
                  <Link href={'/dashboard/news/' + o.id} className="group flex items-center gap-3 py-3">
                    <span className="flex h-12 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border-2 border-white bg-neutral-100 text-neutral-300 shadow-sm ring-1 ring-neutral-200">
                      {o.coverUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element -- обложка из хранилища или со старого сайта
                        <img src={o.coverUrl} alt="" loading="lazy" className="size-full object-cover" />
                      ) : (
                        <Newspaper size={16} aria-hidden />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13.5px] font-semibold text-neutral-900 group-hover:text-brand-700">{o.title}</span>
                      <span className="mt-0.5 flex items-center gap-2 text-[12.5px] text-neutral-500">
                        <span className="truncate">{author}</span>
                        <span className="h-3 w-px shrink-0 bg-neutral-300" aria-hidden />
                        <span className="shrink-0 tabular-nums">{ddmmyyyy(o.publishedOn)}</span>
                      </span>
                    </span>
                    <ChevronRight size={16} className="shrink-0 text-neutral-400" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </section>
  );
}
