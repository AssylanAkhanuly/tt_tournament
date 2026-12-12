'use client';

/* Тест идёт ✳ (08.12.2026; образец — Uxcel «Completing an assessment», навигация по вопросам слева — просьба владельца
   продукта): режим во всё окно.

   - шапки нет ✳ (просьба владельца продукта: «убрать шапку совсем»);
   - слева — всё о тесте ✳ (просьба владельца продукта: «в теле — только вопрос, картинки и варианты»): время кольцом,
     номера вопросов (`ExamNav` кита: текущий залит, отвеченные подкрашены; легенды нет), «N/M» отвеченных, внизу
     «Завершить тест» — без подписей (просьбы владельца продукта: ни темы, ни «Вопрос N из M», ни «Отвечено …»); колонка во всю высоту, нижняя полоса «Назад / Дальше» — только под
     вопросом (просьбы владельца продукта; «Выйти из теста» снят — уйти можно, только завершив тест); на
     телефоне колонки нет — узкая полоса сверху: крестик, «N/M», время, «Завершить», и номера строкой под ней;
   - в центре — только вопрос (текст и картинка, если есть) и варианты: длинными строками с буквой (А–Г) слева, а
     если у вариантов есть картинки — плитками в сетку;
   - снизу — «Назад» и «Дальше»; на последнем вопросе «Дальше» неактивна (завершают кнопкой «Завершить тест» слева).

   Клавиши: 1–4 — вариант, ← → — вопросы. Верного варианта в ответе сервера нет. Время вышло — тест завершается сам (из
   обратного вызова таймера); ушёл со страницы — браузер спросит, попытка сгорает (сервер при следующем чтении). */

import { AlertDialog, Button } from '@heroui/react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';

import { finishAttestation, type RunningTest, type TestResult } from '@/entities/attestation';
import { ExamNav, useNarrow } from '@/shared/kit/app';
import { AlertSheet } from '@/shared/ui/ModalSheet';

import { Options } from './Options';
import { ExamBottom, ExamTop, mmss, TimerRing } from './parts';

export function Exam({ test, minutes, onDone, onExit }: { test: RunningTest; minutes: number; onDone: (r: TestResult) => void; onExit: () => void }) {
  const narrow = useNarrow();
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ask, setAsk] = useState<'finish' | 'exit' | null>(null);
  const deadline = Date.parse(test.deadline);
  const sent = useRef(false);
  const total = test.questions.length;
  const q = test.questions[i];
  const last = i === total - 1;
  const answered = Object.keys(answers).length;
  const leftMs = deadline - now;
  const hot = leftMs < 60_000;

  const submit = useCallback(async () => {
    if (sent.current) return;
    sent.current = true;
    setBusy(true);
    try {
      onDone(await finishAttestation(test.attempt.id, answers));
    } catch (e) {
      sent.current = false;
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }, [answers, onDone, test.attempt.id]);

  // Последний `submit` — для таймера: время вышло — тест завершается сам (из обратного вызова таймера, не из эффекта).
  const submitRef = useRef(submit);
  useEffect(() => {
    submitRef.current = submit;
  }, [submit]);
  useEffect(() => {
    const t = setInterval(() => {
      const at = Date.now();
      setNow(at);
      if (at >= deadline) void submitRef.current();
    }, 1000);
    return () => clearInterval(t);
  }, [deadline]);
  // Уход со страницы посреди теста — браузер спросит; вернувшись, судья найдёт попытку сгоревшей (сервер).
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  const pick = useCallback((k: number) => setAnswers((a) => ({ ...a, [test.questions[i].id]: k })), [i, test.questions]);
  // Клавиатура: 1–4 — вариант, ← → — вопросы. Пока открыт вопрос «Завершить / Выйти?» — молчит.
  useEffect(() => {
    if (ask) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && e.target.closest('input, textarea')) return;
      const k = Number(e.key) - 1;
      if (k >= 0 && k < test.questions[i].options.length) pick(k);
      else if (e.key === 'ArrowRight') setI((n) => Math.min(total - 1, n + 1));
      else if (e.key === 'ArrowLeft') setI((n) => Math.max(0, n - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ask, i, pick, test.questions, total]);

  const marks = test.questions.map((x, k) => ({ n: k + 1, answered: answers[x.id] !== undefined, current: k === i }));
  const clock = (
    <>
      <TimerRing share={leftMs / (minutes * 60_000)} hot={hot} />
      <span className={hot ? 'text-red-600' : undefined} data-testid="exam-timer">
        {mmss(leftMs)}
      </span>
    </>
  );
  const answeredLine = (
    <span className="font-semibold text-neutral-900 tabular-nums" data-testid="exam-answered" title="Отвечено">
      {answered}/{total}
    </span>
  );

  return (
    <div className="hero-scope fixed inset-0 z-50 flex flex-col bg-white text-neutral-900" data-testid="attestation-exam">
      {narrow && (
        <ExamTop
          onClose={() => setAsk('exit')}
          progress={
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-neutral-900 px-2 py-0.5 text-[11px] font-semibold text-white tabular-nums">
                {i + 1}/{total}
              </span>
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-neutral-100">
                <div className="h-full rounded-full bg-brand-600 transition-all" style={{ width: `${(answered / Math.max(1, total)) * 100}%` }} />
              </div>
            </div>
          }
          clock={clock}
          action={
            <Button size="sm" variant="outline" className="rounded-xl" isDisabled={busy} onPress={() => setAsk('finish')} data-testid="exam-finish">
              Завершить
            </Button>
          }
        />
      )}
      {narrow && (
        <div className="shrink-0 border-b border-neutral-100 px-4 py-2">
          <ExamNav marks={marks} onGo={setI} row />
        </div>
      )}

      <div className="flex min-h-0 flex-1">
        {!narrow && (
          <aside className="flex w-72 shrink-0 flex-col gap-5 overflow-y-auto border-r border-neutral-100 p-5">
            <div className="flex items-center justify-center gap-3" data-testid="exam-clock">
              <TimerRing share={leftMs / (minutes * 60_000)} hot={hot} size="lg" />
              <span className={'text-[26px] leading-none font-bold tabular-nums ' + (hot ? 'text-red-600' : '')} data-testid="exam-timer">
                {mmss(leftMs)}
              </span>
            </div>
            <ExamNav marks={marks} onGo={setI} />
            <div className="border-t border-neutral-100 pt-3 text-[13px] text-neutral-500">{answeredLine}</div>
            <Button variant="outline" className="mt-auto w-full rounded-xl" isDisabled={busy} onPress={() => setAsk('finish')} data-testid="exam-finish">
              Завершить тест
            </Button>
          </aside>
        )}

        <div className="flex min-w-0 flex-1 flex-col">
        <main className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto flex max-w-3xl flex-col gap-6 px-6 py-12 max-md:px-4 max-md:py-6">
            <h2 className="m-0 text-[24px] leading-snug font-bold max-md:text-[19px]" data-testid="quiz-question-text">
              {q.text}
            </h2>
            {q.image && <img src={q.image} alt="" className="max-h-80 w-full rounded-xl border border-neutral-100 bg-neutral-50 object-contain" data-testid="exam-question-image" />}
            <Options q={q} picked={answers[q.id]} onPick={pick} />
          </div>
        </main>
          <ExamBottom
            left={
              error ? (
                <span className="text-red-600" role="alert" data-testid="exam-error">
                  {error}
                </span>
              ) : narrow ? (
                answeredLine
              ) : undefined
            }
          >
            <Button variant="outline" size="lg" className="rounded-xl" isDisabled={i === 0} onPress={() => setI(i - 1)} data-testid="exam-prev">
              <ChevronLeft size={16} /> Назад
            </Button>
            <Button variant="primary" size="lg" className="rounded-xl" isDisabled={last} onPress={() => setI(i + 1)} data-testid="exam-next">
              Дальше <ChevronRight size={16} />
            </Button>
          </ExamBottom>
        </div>
      </div>


      <AlertSheet isOpen={ask !== null} onOpenChange={(v) => !v && setAsk(null)} testId={ask === 'exit' ? 'exam-exit-confirm' : 'exam-finish-confirm'}>
        <AlertDialog.Header>
          <AlertDialog.Heading>{ask === 'exit' ? 'Выйти из теста?' : 'Завершить тест?'}</AlertDialog.Heading>
        </AlertDialog.Header>
        <AlertDialog.Body>
          <p className="m-0 text-[14px]">
            Отвечено {answered} из {total}
          </p>
        </AlertDialog.Body>
        <AlertDialog.Footer>
          <Button slot="close" variant="tertiary">
            Вернуться
          </Button>
          {ask === 'exit' ? (
            <Button slot="close" variant="danger" onPress={onExit} data-testid="exam-exit-ok">
              Выйти
            </Button>
          ) : (
            <Button slot="close" variant="primary" onPress={() => void submit()} data-testid="exam-finish-ok">
              Завершить
            </Button>
          )}
        </AlertDialog.Footer>
      </AlertSheet>
    </div>
  );
}
