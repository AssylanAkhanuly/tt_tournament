'use client';

/* «О новости» сбоку от редактора ✳ (12.12.2026, образец владельца продукта — карточка справа на «CMS edit page» Untitled
   UI, pinterest.com/pin/569494315405451101). Карточка во всю высоту колонки, прокручивается внутри себя. Сверху во всю
   ширину, без полей и скруглений, обложка новости и на ней «Изменить обложку», на её нижнем крае — снимок
   автора с галочкой у опубликованной; имя, три числа новости — читатели, минуты чтения, комментарии, — значками дата
   публикации, «Копировать ссылку» и «На сайте»; ниже «О новости» — дата и когда правили — и другие новости автора. Через точечные линии. */

import { Button, Calendar, I18nProvider, Popover, Tooltip } from '@heroui/react';
import { parseDate } from '@internationalized/date';
import { BadgeCheck, BookOpenText, CalendarDays, Check, ChevronRight, Clock3, ExternalLink, Eye, ImagePlus, Link2, MessageSquareText, Newspaper } from 'lucide-react';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';

import { type AuthorCard, type NewsItem } from '@/entities/news';
import { ago } from '@/shared/lib/ago';
import { PersonAvatar } from '@/shared/ui/PersonAvatar';

const ddmmyyyy = (iso: string) => iso.split('-').reverse().join('.');
/** Слов в минуту — как у «N мин чтения» на сайте (`server/site/news.ts`). */
const WPM = 180;

const Dots = () => <span className="block h-0.5 bg-[radial-gradient(circle,var(--color-neutral-300)_1px,transparent_1.2px)] bg-[size:7px_2px]" aria-hidden />;

function Stat({ label, icon, value, testId }: { label: string; icon: ReactNode; value: string; testId: string }) {
  return (
    <div className="min-w-0 border-l border-neutral-200 pl-3.5 first:border-0 first:pl-0">
      <dt className="truncate text-[12px] font-medium text-neutral-500">{label}</dt>
      <dd className="m-0 mt-1 flex items-center gap-1.5 text-[15px] font-semibold text-neutral-900 tabular-nums [&_svg]:size-4 [&_svg]:text-neutral-400" data-testid={testId}>
        {icon}
        {value}
      </dd>
    </div>
  );
}

const Fact = ({ icon, children }: { icon: ReactNode; children: ReactNode }) => (
  <li className="flex min-w-0 items-center gap-2.5 text-[13.5px] text-neutral-600 [&>svg]:size-[17px] [&>svg]:shrink-0 [&>svg]:text-neutral-400">
    {icon}
    <span className="min-w-0 truncate">{children}</span>
  </li>
);

const ICON_BUTTON = 'inline-flex size-8 cursor-pointer items-center justify-center rounded-xl border border-neutral-200 bg-transparent p-0 text-neutral-900 hover:bg-neutral-50';

/** Дата публикации: значок открывает календарь; сама дата — строкой в «О новости». */
function PublishDate({ value, onChange }: { value: string; onChange: (iso: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <I18nProvider locale="ru-RU">
      <Popover isOpen={open} onOpenChange={setOpen}>
        <Popover.Trigger className={ICON_BUTTON} aria-label="Дата публикации" data-testid="news-field-date">
          <CalendarDays size={16} />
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

export function NewsAside({ item, card, author, avatar, publishedOn, onDate, dateError, body, cover, comments, onPickCover }: {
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
      <div className="relative aspect-[5/2] bg-[linear-gradient(120deg,var(--color-brand-100),color-mix(in_srgb,var(--color-qtt-lilac)_45%,var(--color-white))_55%,color-mix(in_srgb,var(--color-qtt-peach)_70%,var(--color-white)))]">
        {cover ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element -- обложка из хранилища или со старого сайта */}
            <img src={cover} alt="" className="size-full object-cover" data-testid="news-cover" />
            <button
              type="button"
              onClick={onPickCover}
              className="absolute top-3 right-3 flex h-8 cursor-pointer items-center gap-1.5 rounded-full border-0 bg-white/90 px-3 font-[inherit] text-[13px] font-medium text-neutral-900 shadow-sm backdrop-blur-sm hover:bg-white"
              data-testid="news-cover-pick"
            >
              <ImagePlus size={15} aria-hidden /> Изменить обложку
            </button>
          </>
        ) : (
          <button type="button" onClick={onPickCover} className="flex size-full cursor-pointer flex-col items-center justify-center gap-1 border-0 bg-transparent font-[inherit] text-[13px] font-medium text-neutral-700" data-testid="news-cover-pick">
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
        <dl className="m-0 mt-4 flex gap-3.5">
          <Stat label="Читатели" icon={<Eye />} value={(item?.readers ?? 0).toLocaleString('ru-RU')} testId="news-readers" />
          <Stat label="Чтение" icon={<BookOpenText />} value={`${Math.max(1, Math.round(words / WPM))} мин`} testId="news-read-time" />
          <Stat label="Комментарии" icon={<MessageSquareText />} value={comments.toLocaleString('ru-RU')} testId="news-comments-total" />
        </dl>
        {/* Значками, подпись — подсказкой ✳ 12.12.2026, просьба владельца продукта. */}
        <div className="mt-4 flex flex-wrap gap-2">
          <PublishDate value={publishedOn} onChange={onDate} />
          {item && (
            <Tooltip delay={150} closeDelay={0}>
              <Button isIconOnly size="sm" variant="outline" aria-label="Копировать ссылку" className="rounded-xl" isDisabled={!live} onPress={() => void copy()} data-testid="news-copy-link">
                {copied ? <Check size={16} className="text-qtt-teal" /> : <Link2 size={16} />}
              </Button>
              <Tooltip.Content placement="bottom" offset={8}>{copied ? 'Скопировано' : 'Копировать ссылку'}</Tooltip.Content>
            </Tooltip>
          )}
          {item && live && (
            // Ссылкой, а не кнопкой: её открывают в новой вкладке и копируют.
            <a href={'/news/' + item.slug} target="_blank" rel="noreferrer" aria-label="На сайте" title="На сайте" className={ICON_BUTTON} data-testid="news-open-site">
              <ExternalLink size={15} />
            </a>
          )}
        </div>
        {dateError && <p className="m-0 mt-1.5 text-[12px] text-red-600">{dateError}</p>}
        <div className="mt-5">
          <Dots />
        </div>
        <h3 className="m-0 mt-5 text-[14px] font-semibold text-neutral-900">О новости</h3>
        <ul className="m-0 mt-2.5 flex list-none flex-col gap-2 p-0">
          <Fact icon={<CalendarDays />}>
            <span data-testid="news-date">{publishedOn ? ddmmyyyy(publishedOn) : 'Дата не выбрана'}</span>
          </Fact>
          {item && <Fact icon={<Clock3 />}>Изменено {ago(item.updatedAt)}</Fact>}
        </ul>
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
