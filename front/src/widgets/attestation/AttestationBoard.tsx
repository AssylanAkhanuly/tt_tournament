'use client';

/* «Аттестация» кабинета судьи ✳ (08.12.2026; flows/00j Э0.14, REFEREES.md «Аттестация»; образец владельца продукта —
   поток Uxcel «Completing an assessment»). Три страницы, у каждой свой адрес (просьба владельца продукта: «попытка —
   отдельной страницей»); переходы между ними задаёт экран (`views/referee`), виджет их не знает:

   - `AttestationOverview` (`/referee/attestation`) — карточка теста, темы, допуск, попытки; «Начать тест» → страница теста;
   - `AttestationTest` (`/referee/attestation/test`) — «Перед началом», отсчёт, тест; завершён — на страницу итога.
     Перезагрузка посреди теста — возврат к идущей попытке, и сервер её сжигает (правило «вернулся — сгорела»);
   - `AttestationResult` (`/referee/attestation/result`) — итог и разбор последней попытки в раскладке теста (`Review`).

   Пояснений о правилах на страницах нет (CLAUDE.md «Текст в интерфейсе»); условия теста — короткими строками на
   «Перед началом», как у образца. */

import { Spinner } from '@heroui/react';
import { useState } from 'react';

import { startAttestation, useMyAttestation, type RunningTest } from '@/entities/attestation';

import { Exam } from './Exam';
import { Overview } from './Overview';
import { PreStart } from './PreStart';
import { Review } from './Review';

const Failed = ({ text }: { text: string }) => <p className="p-6 text-[13px] text-red-600">{text}</p>;

export function AttestationOverview({ onStart }: { onStart: () => void }) {
  const me = useMyAttestation();
  if (me.error) return <Failed text={me.error} />;
  if (!me.data) return <Spinner className="m-auto self-center" />;
  return (
    <div className="flex h-full min-h-0 flex-col overflow-y-auto bg-neutral-100 md:bg-transparent" data-testid="attestation">
      <Overview d={me.data} onStart={onStart} />
    </div>
  );
}

export function AttestationTest({ onCancel, onFinished }: { onCancel: () => void; onFinished: () => void }) {
  const me = useMyAttestation();
  const [test, setTest] = useState<RunningTest | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  async function begin() {
    setStarting(true);
    setError(null);
    try {
      setTest(await startAttestation());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setStarting(false);
    }
  }

  if (me.error) return <Failed text={me.error} />;
  if (!me.data) return <Spinner className="m-auto self-center" />;
  if (test) return <Exam test={test} minutes={me.data.settings.minutes} onDone={onFinished} onExit={onCancel} />;
  return <PreStart d={me.data} busy={starting} error={error} onCancel={onCancel} onGo={() => void begin()} onRetry={() => setError(null)} />;
}

export function AttestationResult({ onBack }: { onBack: () => void }) {
  const me = useMyAttestation();
  if (me.error) return <Failed text={me.error} />;
  if (!me.data) return <Spinner className="m-auto self-center" />;
  const last = me.data.last;
  return (
    <div className="flex h-full min-h-0 flex-col overflow-y-auto bg-neutral-100 md:bg-transparent" data-testid="attestation">
      {last ? <Review r={last} d={me.data} onBack={onBack} /> : <p className="m-0 p-6 text-[13px] text-neutral-500">Попыток ещё не было</p>}
    </div>
  );
}
