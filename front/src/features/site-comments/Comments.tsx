'use client';

/* Комментарии под новостью ✳ (12.12.2026, решение владельца продукта; SITE.md «Комментарии»). Одна лента в двух видах:
   `site` — на странице новости, во всю колонку; `desk` — у администратора сбоку от редактора (читает, отвечает, удаляет
   любой). По дням: аватар, имя, когда, текст; ответы — с линией слева, сворачиваются строкой «2 ответа · 25 мин назад».
   Поле — вошедшему (Enter — отправить, Shift+Enter — новая строка); гостю на его месте — предложение войти, после
   входа он возвращается сюда же. */

import { Button } from '@heroui/react';
import { CornerDownRight, SendHorizontal, Trash2, X } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { addComment, deleteComment, fetchComments, type Comment } from '@/entities/site-comment';
import { useSession } from '@/entities/session';
import { ago, agoOrTime, byDay } from '@/shared/lib/ago';
import { useLoad } from '@/shared/lib/useLoad';
import { Loading } from '@/shared/ui/Loading';
import { PersonAvatar } from '@/shared/ui/PersonAvatar';
import { T, useSiteText } from '@/shared/i18n/Site';

const forms: Partial<Record<Intl.LDMLPluralRule, string>> = { one: 'ответ', few: 'ответа' };
const plural = new Intl.PluralRules('ru-RU');

const LOOK = {
  desk: { name: 'text-[0.84375rem]', time: 'text-[0.71875rem]', text: 'text-[0.8125rem] text-neutral-600', meta: 'pl-11 text-[0.75rem]', input: 'text-[0.84375rem] max-md:text-[1rem]', form: 'rounded-2xl bg-white p-3 ring-1 ring-neutral-200 focus-within:ring-brand-300' },
  site: { name: 'text-[0.9375rem]', time: 'text-[0.8125rem]', text: 'text-[0.96875rem] text-neutral-700', meta: 'pl-11 text-[0.84375rem]', input: 'text-[1rem]', form: 'rounded-3xl bg-neutral-100 p-4 focus-within:ring-2 focus-within:ring-brand-300 md:p-5' },
} as const;

export function Comments({ news, look, closed = false, back, onCount, className = '' }: {
  news: string;
  look: keyof typeof LOOK;
  /** Новость не на сайте: писать нельзя — комментарий вышел бы вместе с ней. */
  closed?: boolean;
  /** Куда вернуться после входа. */
  back?: string;
  /** Число комментариев изменилось — для значка на вкладке. */
  onCount?: (n: number) => void;
  className?: string;
}) {
  const { user, loading } = useSession();
  // Вошедшему сервер отмечает, что он может удалить, — с входом список читается заново.
  const load = useLoad(() => fetchComments(news), news + (user?.id ?? ''));
  // Ответ сервера на отправку свежее первого чтения.
  const [fresh, setFresh] = useState<Comment[] | null>(null);
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<Comment | null>(null);
  // Ветки раскрыты; помним только свёрнутые руками.
  const [folded, setFolded] = useState<Set<string>>(() => new Set());
  const tr = useSiteText();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const s = LOOK[look];
  const site = look === 'site';

  const all = fresh ?? load.data ?? [];
  const roots = all.filter((c) => !c.parent);
  const repliesOf = (c: Comment) => all.filter((r) => r.parent === c.id);
  const canWrite = !!user && !closed;
  const show = (rows: Comment[]) => {
    setFresh(rows);
    onCount?.(rows.length);
  };

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const submit = () => {
    if (!text.trim() || busy) return;
    void run(async () => {
      show(await addComment(news, text, replyTo?.id ?? null));
      if (replyTo) setFolded((f) => new Set([...f].filter((x) => x !== replyTo.id)));
      setText('');
      setReplyTo(null);
    });
  };
  const remove = (c: Comment) =>
    void run(async () => {
      await deleteComment(c.id);
      show(all.filter((x) => x.id !== c.id && x.parent !== c.id));
      if (replyTo?.id === c.id) setReplyTo(null);
    });

  const row = (c: Comment, reply: boolean) => (
    <div key={c.id} className="group/comment flex gap-3" data-testid={reply ? 'comment-reply' : 'comment'} data-author={c.author}>
      <PersonAvatar name={c.author} src={c.avatar} size="sm" />
      <div className="min-w-0 flex-1">
        <p className="m-0 flex items-baseline gap-2 leading-tight">
          <span className={`truncate font-semibold text-neutral-900 ${s.name}`}>{c.author}</span>
          <time dateTime={c.createdAt} className={`shrink-0 text-neutral-500 ${s.time}`}>
            {agoOrTime(c.createdAt)}
          </time>
          {c.canDelete && (
            <button
              type="button"
              aria-label="Удалить комментарий"
              disabled={busy}
              onClick={() => remove(c)}
              className="ml-auto shrink-0 cursor-pointer border-0 bg-transparent p-0 text-neutral-400 opacity-0 group-hover/comment:opacity-100 hover:text-red-600 focus-visible:opacity-100 max-md:opacity-100"
              data-testid="comment-delete"
            >
              <Trash2 size={site ? 16 : 14} />
            </button>
          )}
        </p>
        <p className={`m-0 mt-1 leading-relaxed break-words whitespace-pre-line ${s.text}`} data-testid="comment-text">
          {c.text}
        </p>
      </div>
    </div>
  );

  const form = canWrite && (
    <form
      className={`shrink-0 ${s.form}`}
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      {replyTo && (
        <p className="m-0 mb-2 flex items-center gap-1.5 text-[0.75rem] text-neutral-500" data-testid="comment-replying">
          <CornerDownRight size={13} className="shrink-0" aria-hidden />
          <span className="truncate">{replyTo.author}</span>
          <button type="button" aria-label="Не отвечать" onClick={() => setReplyTo(null)} className="ml-auto cursor-pointer border-0 bg-transparent p-0 text-neutral-400 hover:text-neutral-900">
            <X size={13} />
          </button>
        </p>
      )}
      <textarea
        id={`comment-input-${look}`}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            submit();
          }
        }}
        rows={2}
        maxLength={2000}
        placeholder={tr('Напишите комментарий…')}
        aria-label={tr('Комментарий')}
        className={`block w-full resize-none border-0 bg-transparent p-0 font-[inherit] leading-relaxed text-neutral-900 outline-none placeholder:text-neutral-400 ${s.input}`}
        data-testid="comment-input"
      />
      <div className="mt-1 flex items-end justify-between gap-3">
        <span className="text-[0.75rem] text-red-600" role="alert" data-testid="comment-error">{error}</span>
        <Button isIconOnly size="sm" variant="primary" type="submit" aria-label="Отправить" className="rounded-xl" isDisabled={busy || !text.trim()} data-testid="comment-send">
          <SendHorizontal size={16} />
        </Button>
      </div>
    </form>
  );

  const next = '?next=' + encodeURIComponent(back ?? '/');
  const signIn = site && !loading && !user && (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-4 rounded-3xl bg-neutral-100 p-5 md:px-6" data-testid="comment-sign-in">
      <p className="m-0 min-w-0 flex-1 basis-56 text-[1rem] font-medium text-neutral-900"><T>Войдите, чтобы оставить комментарий</T></p>
      <span className="flex gap-2">
        <Link href={'/login' + next} className="inline-flex h-11 items-center rounded-full bg-neutral-900 px-6 text-[0.9375rem] font-semibold text-white hover:bg-neutral-800" data-testid="comment-login">
          <T>Войти</T>
        </Link>
        <Link href="/register" className="inline-flex h-11 items-center rounded-full bg-white px-6 text-[0.9375rem] font-semibold text-neutral-900 hover:bg-neutral-50">
          <T>Регистрация</T>
        </Link>
      </span>
    </div>
  );

  const list = (
    <div className={site ? 'flex flex-col gap-7' : 'flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-2.5 pt-2 pb-4'}>
      {!load.data && !load.error && !fresh && <Loading />}
      {load.error && <p className="m-0 text-[0.8125rem] text-red-600">{load.error}</p>}
      {(load.data || fresh) && !roots.length && (
        <p className={'m-0 text-neutral-500 ' + (site ? 'text-[0.9375rem]' : 'py-6 text-center text-[0.8125rem]')} data-testid="comments-empty">
          <T>Комментариев нет</T>
        </p>
      )}
      {byDay(roots, (c) => c.createdAt).map(([day, rows]) => (
        <div key={day} className={'flex flex-col ' + (site ? 'gap-6' : 'gap-4')}>
          <p className={'m-0 text-neutral-400 ' + s.time}>{day}</p>
          {rows.map((c) => {
            const replies = repliesOf(c);
            const shown = !folded.has(c.id);
            return (
              <div key={c.id} className="flex flex-col gap-2.5 border-b border-neutral-200/70 pb-4 last:border-0 last:pb-0">
                {row(c, false)}
                {(replies.length > 0 || canWrite) && (
                  <div className={`flex items-center gap-3 ${s.meta}`}>
                    {replies.length > 0 && (
                      <button
                        type="button"
                        aria-expanded={shown}
                        onClick={() =>
                          setFolded((f) => {
                            const after = new Set(f);
                            if (!after.delete(c.id)) after.add(c.id);
                            return after;
                          })
                        }
                        className="cursor-pointer border-0 bg-transparent p-0 text-neutral-500 hover:text-neutral-900"
                        data-testid="comment-replies"
                      >
                        <span className="font-semibold text-neutral-700">
                          {replies.length} {forms[plural.select(replies.length)] ?? 'ответов'}
                        </span>{' '}
                        {ago(replies[replies.length - 1].createdAt)}
                      </button>
                    )}
                    {canWrite && (
                      <button
                        type="button"
                        onClick={() => {
                          setReplyTo(c);
                          document.getElementById(`comment-input-${look}`)?.focus();
                        }}
                        className="cursor-pointer border-0 bg-transparent p-0 font-medium text-neutral-500 hover:text-neutral-900"
                        data-testid="comment-reply-to"
                      >
                        <T>Ответить</T>
                      </button>
                    )}
                  </div>
                )}
                {shown && replies.length > 0 && <div className="ml-4 flex flex-col gap-3.5 border-l-2 border-neutral-200 pt-1 pl-6 [&_[data-testid=person-avatar]]:size-7">{replies.map((r) => row(r, true))}</div>}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );

  if (!site)
    return (
      <section className={`flex min-h-0 flex-col rounded-3xl glass p-2.5 ${className}`} aria-label="Комментарии" data-testid="comments">
        {list}
        {form}
      </section>
    );
  return (
    // `scroll-mt` — под липкую шапку: после входа человек возвращается к `#comments`.
    <section id="comments" className={`flex scroll-mt-28 flex-col gap-7 ${className}`} aria-labelledby="comments-title" data-testid="comments">
      <h2 id="comments-title" className="m-0 flex items-baseline gap-3 text-2xl font-semibold tracking-tight text-neutral-900 md:text-3xl">
        <T>Комментарии</T> {all.length > 0 && <span className="text-lg font-medium text-neutral-400 tabular-nums" data-testid="comments-count">{all.length}</span>}
      </h2>
      {form || signIn}
      {list}
    </section>
  );
}
