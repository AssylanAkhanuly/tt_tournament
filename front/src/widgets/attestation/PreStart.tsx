'use client';

/* «Перед началом» и отсчёт ✳ (08.12.2026; образец — Uxcel «Completing an assessment», экраны «Before you start» и
   «Starting in…»). Режим теста уже открыт (шапки нет — крестик в углу), в
   центре — что за тест и четыре условия значками; «Начать» внизу справа. После «Начать» — отсчёт 3 секунды, и только
   потом сервер заводит попытку: время теста не тратится на отсчёт и загрузку. */

import { Button } from '@heroui/react';
import { ArrowLeftRight, ClipboardCheck, Clock, Keyboard, LogOut, Target, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';

import type { MyAttestation } from '@/entities/attestation';

import { ExamBottom } from './parts';

const COUNTDOWN = 3;

function Rule({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <li className="flex items-start gap-3 text-[14px] leading-snug text-neutral-700">
      <span className="mt-0.5 text-neutral-400">{icon}</span>
      <span>{children}</span>
    </li>
  );
}

/** Отсчёт перед первым вопросом: кольцо убывает, по нулю — `onDone`. */
function Countdown({ onDone }: { onDone: () => void }) {
  const [left, setLeft] = useState(COUNTDOWN);
  useEffect(() => {
    const t = setInterval(() => setLeft((n) => Math.max(0, n - 1)), 1000);
    return () => clearInterval(t);
  }, []);
  // Ноль — один вызов: обновление состояния React вправе выполнить дважды, поэтому не из него.
  const fired = useRef(false);
  useEffect(() => {
    if (left > 0 || fired.current) return;
    fired.current = true;
    onDone();
  }, [left, onDone]);
  const r = 34;
  const c = 2 * Math.PI * r;
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4" data-testid="attestation-countdown">
      <div className="relative size-24">
        <svg viewBox="0 0 80 80" className="size-full -rotate-90" aria-hidden>
          <circle cx="40" cy="40" r={r} fill="none" strokeWidth="6" className="stroke-neutral-100" />
          <circle cx="40" cy="40" r={r} fill="none" strokeWidth="6" strokeLinecap="round" strokeDasharray={`${(c * left) / COUNTDOWN} ${c}`} className="stroke-amber-400 transition-all duration-700" />
        </svg>
        <span className="absolute inset-0 grid place-items-center text-[32px] font-bold tabular-nums">{left}</span>
      </div>
      <span className="text-[16px] font-semibold">Начало через…</span>
    </div>
  );
}

export function PreStart({ d, busy, error, onCancel, onGo, onRetry }: {
  d: MyAttestation;
  busy: boolean;
  error: string | null;
  onCancel: () => void;
  /** Отсчёт кончился — завести попытку. */
  onGo: () => void;
  /** Новое нажатие «Начать» — снять прежний отказ. */
  onRetry: () => void;
}) {
  const [run, setRun] = useState(0);
  const counting = run > 0 && !error;
  const minutes = d.settings.minutes;
  return (
    <div className="hero-scope fixed inset-0 z-50 flex flex-col bg-white text-neutral-900" data-testid="attestation-prestart">
      <button
        type="button"
        onClick={onCancel}
        aria-label="Закрыть"
        className="absolute top-4 left-4 z-10 grid size-9 cursor-pointer place-items-center rounded-lg text-neutral-500 hover:bg-neutral-100"
      >
        <X size={18} />
      </button>
      {counting ? (
        <Countdown key={run} onDone={onGo} />
      ) : (
        <div className="flex flex-1 flex-col items-center overflow-y-auto px-6 py-12 max-md:px-4 max-md:py-8">
          <span className="grid size-20 place-items-center rounded-3xl bg-brand-600 text-white" aria-hidden>
            <ClipboardCheck size={36} />
          </span>
          <span className="mt-5 text-[11px] font-semibold tracking-wider text-neutral-400 uppercase">Аттестация</span>
          <h1 className="m-0 mt-1 text-[28px] font-bold max-md:text-[22px]">Аттестация судей</h1>
          <p className="m-0 mt-2 text-[13.5px] text-neutral-500">
            {minutes} мин · {d.total} вопросов · проходной {d.settings.passScore}
          </p>
          <div className="mt-8 w-full max-w-xl border-t border-neutral-100 pt-6">
            <h2 className="m-0 mb-4 text-center text-[13px] font-semibold text-neutral-500">Перед началом</h2>
            <ul className="m-0 grid list-none grid-cols-2 gap-x-8 gap-y-4 p-0 max-md:grid-cols-1">
              <Rule icon={<Clock size={17} />}>{minutes} минут на весь тест — время идёт без пауз</Rule>
              <Rule icon={<Target size={17} />}>Проходной балл — {d.settings.passScore} из {d.total}</Rule>
              <Rule icon={<LogOut size={17} />}>Выход или перезагрузка страницы — попытка сгорает</Rule>
              <Rule icon={<ArrowLeftRight size={17} />}>К вопросам можно возвращаться до завершения</Rule>
              <Rule icon={<Keyboard size={17} />}>Клавиши 1–4 — ответ, ← → — вопросы</Rule>
            </ul>
          </div>
          {error && (
            <p className="m-0 mt-6 text-[13px] text-red-600" role="alert" data-testid="attestation-error">
              {error}
            </p>
          )}
        </div>
      )}
      <ExamBottom left={`Попыток осталось: ${d.attemptsLeft}`}>
        <Button variant="primary" size="lg" className="rounded-xl" isDisabled={counting || busy}
          onPress={() => {
            onRetry();
            setRun((n) => n + 1);
          }} data-testid="attestation-start-ok">
          Начать
        </Button>
      </ExamBottom>
    </div>
  );
}
