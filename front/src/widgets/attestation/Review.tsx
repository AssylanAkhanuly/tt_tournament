'use client';

/* Итог и разбор ✳ (08.12.2026, просьба владельца продукта: «разбор — так же, как экран теста, с пояснением под
   вариантами в рамке»). Режим во всё окно, раскладка теста:

   - слева во всю высоту — балл (верных из всех), «Сдан / Не сдан», порог и допуск; номера вопросов: верно — зелёным,
     ошибка — красным, текущий залит; внизу «К аттестации»;
   - в центре — вопрос (текст, картинка) и варианты: верный зелёным с галочкой, свой неверный красным с крестиком;
     под ними — пояснение в рамке;
   - снизу, под вопросом — «Назад / Дальше»; на телефоне колонки нет — узкая полоса сверху (крестик, «N/M», балл) и
     номера строкой. */

import { Button, Chip } from '@heroui/react';
import { ChevronLeft, ChevronRight, Lightbulb } from 'lucide-react';
import { useState } from 'react';

import type { Attempt, MyAttestation, ReviewItem } from '@/entities/attestation';
import { useNarrow } from '@/shared/kit/app';

import { Options } from './Options';
import { ExamBottom, ExamTop, outcome, StateChip } from './parts';

function ReviewNav({ items, i, onGo, row }: { items: ReviewItem[]; i: number; onGo: (k: number) => void; row?: boolean }) {
  return (
    <div className={row ? 'flex gap-1.5 overflow-x-auto pb-1' : 'grid grid-cols-5 gap-1.5'} data-testid="review-nav">
      {items.map((q, k) => {
        const right = q.answer === q.correct;
        const on = k === i;
        return (
          <button
            key={q.id}
            type="button"
            aria-label={'Вопрос ' + (k + 1)}
            aria-current={on || undefined}
            data-right={right ? 'yes' : 'no'}
            onClick={() => onGo(k)}
            className={
              'flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[12.5px] font-semibold tabular-nums ' +
              (on
                ? right
                  ? 'bg-emerald-500 text-white'
                  : 'bg-qtt-coral text-white'
                : right
                  ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                  : 'bg-[color-mix(in_srgb,var(--color-qtt-coral)_20%,transparent)] text-qtt-coral ring-1 ring-[color-mix(in_srgb,var(--color-qtt-coral)_35%,white)]')
            }
          >
            {k + 1}
          </button>
        );
      })}
    </div>
  );
}

export function Review({ r, d, onBack }: { r: Attempt & { review: ReviewItem[] }; d: MyAttestation; onBack: () => void }) {
  const narrow = useNarrow();
  const [i, setI] = useState(0);
  const items = r.review;
  const total = items.length;
  const q = items[i];
  const passed = r.status === 'passed';
  const score = (
    <span className="tabular-nums">
      <span data-testid="quiz-result-right">{r.score ?? 0}</span>/{r.total}
    </span>
  );

  return (
    <div className="hero-scope fixed inset-0 z-50 flex flex-col bg-white text-neutral-900" data-testid="attestation-result" data-status={r.status}>
      {narrow && (
        <>
          <ExamTop
            onClose={onBack}
            progress={
              <span className="rounded-full bg-neutral-900 px-2 py-0.5 text-[11px] font-semibold text-white tabular-nums">
                {total ? i + 1 : 0}/{total}
              </span>
            }
            clock={score}
            action={
              <Chip size="sm" variant="soft" color={passed ? 'success' : 'danger'}>
                {outcome(r.status)}
              </Chip>
            }
          />
          {total > 0 && (
            <div className="shrink-0 border-b border-neutral-100 px-4 py-2">
              <ReviewNav items={items} i={i} onGo={setI} row />
            </div>
          )}
        </>
      )}

      <div className="flex min-h-0 flex-1">
        {!narrow && (
          <aside className="flex w-72 shrink-0 flex-col gap-5 overflow-y-auto border-r border-neutral-100 p-5">
            <div className="flex flex-col items-center gap-2">
              <span className={'text-[40px] leading-none font-bold ' + (passed ? 'text-emerald-600' : 'text-qtt-coral')}>{score}</span>
              <Chip size="sm" variant="soft" color={passed ? 'success' : 'danger'} data-testid="attestation-result-outcome">
                {outcome(r.status)}
              </Chip>
              <span className="text-[12px] text-neutral-500">проходной {r.passScore}</span>
              <StateChip state={d.clearance.state} />
            </div>
            {total > 0 && <ReviewNav items={items} i={i} onGo={setI} />}
            <Button variant="outline" className="mt-auto w-full rounded-xl" onPress={onBack} data-testid="attestation-back">
              К аттестации
            </Button>
          </aside>
        )}

        <div className="flex min-w-0 flex-1 flex-col">
          <main className="min-h-0 flex-1 overflow-y-auto">
            {q ? (
              <div className="mx-auto flex max-w-3xl flex-col gap-6 px-6 py-12 max-md:px-4 max-md:py-6" data-testid="attestation-review-item" data-right={q.answer === q.correct ? 'yes' : 'no'}>
                <h2 className="m-0 text-[24px] leading-snug font-bold max-md:text-[19px]" data-testid="quiz-question-text">
                  {q.text}
                </h2>
                {/* eslint-disable-next-line @next/next/no-img-element -- картинка вопроса из своего хранилища */}
                {q.image && <img src={q.image} alt="" className="max-h-80 w-full rounded-xl border border-neutral-100 bg-neutral-50 object-contain" />}
                <Options q={q} picked={q.answer} correct={q.correct} />
                {q.explanation && (
                  <div className="flex gap-3 rounded-xl border border-neutral-200 bg-(--surface) p-4" data-testid="review-explanation">
                    <Lightbulb size={18} className="mt-0.5 shrink-0 text-amber-500" />
                    <p className="m-0 text-[14px] leading-relaxed text-neutral-700">{q.explanation}</p>
                  </div>
                )}
              </div>
            ) : (
              <p className="m-0 p-6 text-[13px] text-neutral-500">Разбора нет</p>
            )}
          </main>
          {total > 0 && (
            <ExamBottom>
              <Button variant="outline" size="lg" className="rounded-xl" isDisabled={i === 0} onPress={() => setI(i - 1)} data-testid="review-prev">
                <ChevronLeft size={16} /> Назад
              </Button>
              <Button variant="primary" size="lg" className="rounded-xl" isDisabled={i === total - 1} onPress={() => setI(i + 1)} data-testid="review-next">
                Дальше <ChevronRight size={16} />
              </Button>
            </ExamBottom>
          )}
        </div>
      </div>
    </div>
  );
}
