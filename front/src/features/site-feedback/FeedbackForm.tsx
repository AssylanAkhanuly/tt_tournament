'use client';

/* Форма обратной связи сайта ✳ (03.12.2026, «ТЗ новый сайт» — «Контакты»: «форма обратной связи»; §12 «Защита
   форм от спама»; SITE.md). Имя, почта, телефон (нужно одно из двух), сообщение. Поле `website` — ловушка для
   программ-рассыльщиков: его не видно и до него не дойти Tab-ом, человек оставляет его пустым. Остальная защита —
   на сервере (`server/site/feedback.ts`): предел с одного адреса и длины полей. */

import { Button, Input, Label, TextArea, TextField } from '@heroui/react';
import { CheckCircle2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';

import { sendFeedback, SiteRequestError } from '@/entities/site-federation';
import { T, useSiteText } from '@/shared/i18n/Site';

/** Поле сайта ✳ (12.12.2026, образец «Contact Us» Luna UI): серая заливка без рамки на светлой панели, рамка — в фокусе и при ошибке. */
const FIELD = 'min-h-12 rounded-xl border border-transparent bg-neutral-200/60 px-4 text-[0.9375rem] shadow-none placeholder:text-neutral-400 focus:border-brand-500 data-[invalid]:border-red-400 max-md:text-base';

const EMPTY = { name: '', email: '', phone: '', message: '', website: '' };
/** Как на сервере (`MESSAGE_MAX`). */
const MESSAGE_MAX = 3000;

export function FeedbackForm() {
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const tr = useSiteText();
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const set = (k: keyof typeof EMPTY) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setErrors({});
    try {
      await sendFeedback(form);
      setSent(true);
      setForm(EMPTY);
    } catch (err) {
      const fields = err instanceof SiteRequestError ? err.fields : {};
      setErrors(fields);
      setError(fields.detail ?? (Object.keys(fields).length ? null : (err as Error).message));
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <div className="flex flex-col items-start gap-4 rounded-2xl bg-white p-6" role="status" data-testid="feedback-sent">
        <p className="m-0 flex items-center gap-2 font-semibold text-brand-700">
          <CheckCircle2 className="size-5" aria-hidden /> <T>Сообщение отправлено</T>
        </p>
        <Button size="sm" variant="outline" onPress={() => setSent(false)} data-testid="feedback-again">
          <T>Написать ещё</T>
        </Button>
      </div>
    );
  }

  const field = (k: 'name' | 'email' | 'phone', label: string, placeholder: string, type = 'text', autoComplete?: string) => (
    <TextField className="flex flex-col gap-2" value={form[k]} onChange={set(k)} isInvalid={!!errors[k]} type={type} autoComplete={autoComplete}>
      <Label><T>{label}</T></Label>
      <Input className={FIELD} placeholder={tr(placeholder)} maxLength={k === 'name' ? 150 : k === 'email' ? 254 : 32} data-testid={'feedback-' + k} />
      {errors[k] && <span className="text-[0.75rem] text-red-600" data-testid={'feedback-error-' + k}>{errors[k]}</span>}
    </TextField>
  );

  return (
    <form onSubmit={(e) => void submit(e)} className="flex flex-1 flex-col gap-5" noValidate data-testid="feedback-form" aria-label="Обратная связь">
      {field('name', 'Имя', 'Имя и фамилия', 'text', 'name')}
      <div className="grid gap-5 sm:grid-cols-2">
        {field('email', 'E-mail', 'you@example.com', 'email', 'email')}
        {field('phone', 'Телефон', '+7 700 000 00 00', 'tel', 'tel')}
      </div>
      <TextField className="flex flex-1 flex-col gap-2" value={form.message} onChange={set('message')} isInvalid={!!errors.message}>
        <Label><T>Сообщение</T></Label>
        <TextArea className={`${FIELD} flex-1 py-3`} rows={6} maxLength={MESSAGE_MAX} data-testid="feedback-message" />
        {errors.message && <span className="text-[0.75rem] text-red-600" data-testid="feedback-error-message">{errors.message}</span>}
      </TextField>
      {/* Ловушка: за пределами экрана, без Tab и подсказок браузера. */}
      <div aria-hidden="true" className="absolute -left-[624.9375rem] h-px w-px overflow-hidden">
        <label>
          Сайт{/* ловушка */}
          <input name="website" tabIndex={-1} autoComplete="off" value={form.website} onChange={(e) => set('website')(e.target.value)} data-testid="feedback-website" />
        </label>
      </div>
      {error && (
        <p className="m-0 text-[0.8125rem] text-red-600" role="alert" data-testid="feedback-error">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={busy}
        className="h-12 cursor-pointer self-start rounded-full border-0 bg-(--pv-accent) text-(--pv-on) px-8 font-[inherit] text-[0.9375rem] font-semibold transition-colors hover:bg-[color-mix(in_srgb,var(--pv-accent)_84%,black)] disabled:cursor-default disabled:opacity-60"
        data-testid="feedback-submit"
      >
        <T>Отправить</T>
      </button>
    </form>
  );
}
