'use client';

/* «Комментарии» материала сайта ✳ (12.12.2026, просьба владельца продукта; образец — панель «Comments» редактора Inkwise,
   dribbble.com/shots/27222028; SITE.md «Комментарии»). Подложка-панель: заголовок с числом и «закрыть», лента по дням —
   аватар, имя, когда, текст; под ним ответы — с линией слева, сворачиваются строкой «2 ответа · 25 мин назад». Внизу белое поле с кнопкой отправки:
   Enter — отправить, Shift+Enter — новая строка. Удалить можно свой. Обсуждают администраторы, гостю не видно. */

import { Button } from '@heroui/react';
import { CornerDownRight, SendHorizontal, Trash2, X } from 'lucide-react';
import { useState } from 'react';

import { addComment, deleteComment, fetchComments, type Comment, type CommentObject } from '@/entities/site-comment';
import { ago, agoOrTime, byDay } from '@/shared/lib/ago';
import { useLoad } from '@/shared/lib/useLoad';
import { Loading } from '@/shared/ui/Loading';
import { PersonAvatar } from '@/shared/ui/PersonAvatar';

const forms: Partial<Record<Intl.LDMLPluralRule, string>> = { one: 'ответ', few: 'ответа' };
const plural = new Intl.PluralRules('ru-RU');

export function CommentsPanel({ type, id, quote, untitled, onClose, onCount, className = '' }: {
  type: CommentObject;
  id: string;
  /** Выделенный в тексте фрагмент: встаёт цитатой в поле; `n` — новый номер на каждое нажатие. */
  quote?: { text: string; n: number };
  /** Без заголовка — он уже на вкладке. */
  untitled?: boolean;
  onClose?: () => void;
  /** Число комментариев изменилось — для значка на кнопке и в списке. */
  onCount?: (n: number) => void;
  className?: string;
}) {
  const load = useLoad(() => fetchComments(type, id), type + id);
  // Ответ сервера на отправку свежее первого чтения.
  const [fresh, setFresh] = useState<Comment[] | null>(null);
  const [text, setText] = useState('');
  const [quoted, setQuoted] = useState(0);
  if (quote && quote.n !== quoted) {
    setQuoted(quote.n);
    if (quote.text) setText(`«${quote.text.length > 200 ? quote.text.slice(0, 200) + '…' : quote.text}»\n`);
  }
  const [replyTo, setReplyTo] = useState<Comment | null>(null);
  // Ветки раскрыты; помним только свёрнутые руками ✳ 12.12.2026.
  const [closed, setClosed] = useState<Set<string>>(() => new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const all = fresh ?? load.data ?? [];
  const roots = all.filter((c) => !c.parent);
  const repliesOf = (c: Comment) => all.filter((r) => r.parent === c.id);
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
      show(await addComment(type, id, text, replyTo?.id ?? null));
      if (replyTo) setClosed((s) => new Set([...s].filter((x) => x !== replyTo.id)));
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
    <div key={c.id} className="group/comment flex gap-3" data-testid={reply ? 'comment-reply' : 'comment'} data-mine={String(c.mine)}>
      <PersonAvatar name={c.author} src={c.avatar} size="sm" />
      <div className="min-w-0 flex-1">
        <p className="m-0 flex items-baseline gap-2 leading-tight">
          <span className="truncate text-[13.5px] font-semibold text-neutral-900">{c.author}</span>
          <time dateTime={c.createdAt} className="shrink-0 text-[11.5px] text-neutral-500">
            {agoOrTime(c.createdAt)}
          </time>
          {c.mine && (
            <button
              type="button"
              aria-label="Удалить комментарий"
              disabled={busy}
              onClick={() => remove(c)}
              className="ml-auto shrink-0 cursor-pointer border-0 bg-transparent p-0 text-neutral-400 opacity-0 group-hover/comment:opacity-100 hover:text-red-600 focus-visible:opacity-100 max-md:opacity-100"
              data-testid="comment-delete"
            >
              <Trash2 size={14} />
            </button>
          )}
        </p>
        <p className="m-0 mt-1 text-[13px] leading-relaxed break-words whitespace-pre-line text-neutral-600" data-testid="comment-text">
          {c.text}
        </p>
      </div>
    </div>
  );

  return (
    <section className={`flex min-h-0 flex-col rounded-3xl bg-[color-mix(in_srgb,var(--color-white)_55%,transparent)] p-2.5 ${className}`} aria-label="Комментарии" data-testid="comments">
      {!untitled && (
        <header className="flex shrink-0 items-center gap-2 px-2.5 pt-1.5 pb-3">
          <h2 className="m-0 text-[15px] font-semibold text-neutral-900">Комментарии</h2>
          {all.length > 0 && <span className="rounded-full bg-white px-2 py-0.5 text-[11.5px] font-semibold text-brand-700 tabular-nums" data-testid="comments-count">{all.length}</span>}
          {onClose && (
            <Button isIconOnly size="sm" variant="ghost" aria-label="Скрыть комментарии" className="ml-auto rounded-xl bg-white" onPress={onClose} data-testid="comments-close">
              <X size={15} />
            </Button>
          )}
        </header>
      )}
      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-2.5 pt-2 pb-4">
        {!load.data && !load.error && !fresh && <Loading />}
        {load.error && <p className="m-0 text-[13px] text-red-600">{load.error}</p>}
        {(load.data || fresh) && !roots.length && (
          <p className="m-0 py-6 text-center text-[13px] text-neutral-500" data-testid="comments-empty">
            Комментариев нет
          </p>
        )}
        {byDay(roots, (c) => c.createdAt).map(([day, rows]) => (
          <div key={day} className="flex flex-col gap-4">
            <p className="m-0 text-[11.5px] text-neutral-400">{day}</p>
            {rows.map((c) => {
              const replies = repliesOf(c);
              const shown = !closed.has(c.id);
              return (
                <div key={c.id} className="flex flex-col gap-2.5 border-b border-neutral-200/70 pb-4 last:border-0 last:pb-0">
                  {row(c, false)}
                  <div className="flex items-center gap-3 pl-11 text-[12px]">
                    {replies.length > 0 && (
                      <button
                        type="button"
                        aria-expanded={shown}
                        onClick={() =>
                          setClosed((s) => {
                            const next = new Set(s);
                            if (!next.delete(c.id)) next.add(c.id);
                            return next;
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
                    <button type="button" onClick={() => setReplyTo(c)} className="cursor-pointer border-0 bg-transparent p-0 font-medium text-neutral-500 hover:text-neutral-900" data-testid="comment-reply-to">
                      Ответить
                    </button>
                  </div>
                  {shown && replies.length > 0 && <div className="ml-4 flex flex-col gap-3.5 border-l-2 border-neutral-200 pt-1 pl-6 [&_[data-testid=person-avatar]]:size-7">{replies.map((r) => row(r, true))}</div>}
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <form
        className="shrink-0 rounded-2xl bg-white p-3 ring-1 ring-neutral-200 focus-within:ring-brand-300"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        {replyTo && (
          <p className="m-0 mb-2 flex items-center gap-1.5 text-[12px] text-neutral-500" data-testid="comment-replying">
            <CornerDownRight size={13} className="shrink-0" aria-hidden />
            <span className="truncate">{replyTo.author}</span>
            <button type="button" aria-label="Не отвечать" onClick={() => setReplyTo(null)} className="ml-auto cursor-pointer border-0 bg-transparent p-0 text-neutral-400 hover:text-neutral-900">
              <X size={13} />
            </button>
          </p>
        )}
        <textarea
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
          placeholder="Напишите комментарий…"
          aria-label="Комментарий"
          className="block w-full resize-none border-0 bg-transparent p-0 font-[inherit] text-[13.5px] leading-relaxed text-neutral-900 outline-none placeholder:text-neutral-400 max-md:text-[16px]"
          data-testid="comment-input"
        />
        <div className="mt-1 flex items-end justify-between gap-3">
          <span className="text-[12px] text-red-600" role="alert">{error}</span>
          <Button isIconOnly size="sm" variant="primary" type="submit" aria-label="Отправить" className="rounded-xl" isDisabled={busy || !text.trim()} data-testid="comment-send">
            <SendHorizontal size={16} />
          </Button>
        </div>
      </form>
    </section>
  );
}
