'use client';

/* Аттестация у администратора федерации ✳ (08.12.2026; flows/05 Э5.13 — у председателя ГСК задумано, по решению
   владельца продукта 08.12.2026 базу ведёт и попытки добавляет администратор; REFEREES.md «Аттестация»). Три вида:

   - «Результаты» — судьи реестра: допуск (чипом), до какого числа, попыток осталось, последний балл; «Добавить
     попытку» с основанием;
   - «Вопросы» — слева темы с квотой и числом вопросов (сумма квот — вопросов в тесте), справа вопросы выбранной
     темы; вопрос — текст, четыре варианта, верный, пояснение для разбора;
   - «Настройки» — срок допуска, проходной балл, попыток, минут, за сколько дней напоминание.

   Правила (кто и когда допущен, что сгорает) считает сервер; экран только показывает и отправляет. */

import { AlertDialog, Button, Chip, Input, Label, Modal, TextArea, TextField } from '@heroui/react';
import { ImagePlus, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useRef, useState } from 'react';

import {
  CLEARANCE_LABEL, createQuestion, createTopic, deleteQuestion, deleteTopic, dmy, grantAttempt, saveAttestationSettings, updateQuestion, uploadAttestationImage,
  updateTopic, useAttestationAdmin, useAttestationResults, useQuestions,
  type AttestationSettings, type ClearanceState, type Question, type ResultRow, type Topic,
} from '@/entities/attestation';
import { DataTable, type DataColumn } from '@/shared/ui/DataTable';
import { AlertSheet, ModalSheet } from '@/shared/ui/ModalSheet';
import { PersonAvatar } from '@/shared/ui/PersonAvatar';
import { Picker } from '@/shared/ui/Picker';

const STATE_TONE: Record<ClearanceState, 'default' | 'success' | 'warning' | 'danger'> = { none: 'default', valid: 'success', expiring: 'warning', expired: 'danger' };
const LETTERS = ['А', 'Б', 'В', 'Г'];
const CARD = 'flex min-w-0 flex-col rounded-2xl border border-neutral-200/80 bg-white';

// ── Результаты ─────────────────────────────────────────────────────────────

function GrantDialog({ row, onClose, onDone }: { row: ResultRow | null; onClose: () => void; onDone: () => void }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function save() {
    if (!row) return;
    setBusy(true);
    setError(null);
    try {
      await grantAttempt(row.id, note.trim());
      setNote('');
      onDone();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <ModalSheet size="sm" testId="attestation-grant" isOpen={row !== null} onOpenChange={(v) => !v && onClose()}>
      <Modal.CloseTrigger aria-label="Закрыть" />
      <Modal.Header>
        <Modal.Heading className="text-lg font-semibold">Добавить попытку</Modal.Heading>
      </Modal.Header>
      <Modal.Body className="flex flex-col gap-3">
        <p className="m-0 text-[14px] font-medium">{row?.name}</p>
        <TextField value={note} onChange={setNote}>
          <Label>Основание</Label>
          <TextArea rows={2} data-testid="attestation-grant-note" />
        </TextField>
        {error && <p className="m-0 text-[13px] text-red-600">{error}</p>}
      </Modal.Body>
      <Modal.Footer className="flex justify-end gap-2">
        <Button variant="tertiary" onPress={onClose}>
          Отмена
        </Button>
        <Button variant="primary" isDisabled={busy} onPress={() => void save()} data-testid="attestation-grant-save">
          Добавить
        </Button>
      </Modal.Footer>
    </ModalSheet>
  );
}

export function AttestationResults() {
  const results = useAttestationResults();
  const [granting, setGranting] = useState<ResultRow | null>(null);
  const columns: DataColumn<ResultRow>[] = [
    {
      id: 'name',
      label: 'Судья',
      rowHeader: true,
      className: 'w-[26%]',
      sortValue: (r) => r.name,
      render: (r) => (
        <span className="flex min-w-0 items-center gap-2.5">
          <PersonAvatar name={r.name} src={r.avatar} id={r.id} />
          <span className="truncate font-medium">{r.name}</span>
        </span>
      ),
    },
    { id: 'region', label: 'Регион', sortValue: (r) => r.region || null, render: (r) => <span className="text-neutral-600">{r.region || '—'}</span> },
    {
      id: 'state',
      label: 'Допуск',
      className: 'w-40',
      sortValue: (r) => r.clearance.state,
      render: (r) => (
        <Chip size="sm" variant="soft" color={STATE_TONE[r.clearance.state]} className="whitespace-nowrap" data-testid="attestation-row-state" data-state={r.clearance.state}>
          {CLEARANCE_LABEL[r.clearance.state]}
        </Chip>
      ),
    },
    { id: 'until', label: 'До', className: 'w-28', sortValue: (r) => r.clearance.validUntil, render: (r) => <span className="tabular-nums text-neutral-600">{dmy(r.clearance.validUntil)}</span> },
    { id: 'last', label: 'Последний балл', className: 'w-36', render: (r) => <span className="tabular-nums">{r.last ? `${r.last.score ?? 0} из ${r.last.total}` : '—'}</span> },
    { id: 'left', label: 'Попыток', align: 'right', className: 'w-24', sortValue: (r) => r.attemptsLeft, render: (r) => <span className="tabular-nums" data-testid="attestation-row-left">{r.attemptsLeft}</span> },
    {
      id: 'actions',
      label: '',
      align: 'right',
      className: 'w-44',
      render: (r) => (
        <Button size="sm" variant="secondary" className="rounded-xl" onPress={() => setGranting(r)} data-testid="attestation-grant-open">
          <Plus size={14} /> Попытка
        </Button>
      ),
    },
  ];
  return (
    <>
      <DataTable
        ariaLabel="Результаты аттестации"
        testId="attestation-results"
        rows={results.data ?? []}
        columns={columns}
        getId={(r) => r.id}
        loading={!results.data && !results.error}
        error={results.error}
        empty="Судей в реестре нет"
        search={{ placeholder: 'Фамилия', text: (r) => r.name, testId: 'attestation-results-search' }}
        defaultSort={{ column: 'name', direction: 'ascending' }}
        rowProps={(r) => ({ 'data-testid': 'attestation-result-row', 'data-name': r.name })}
      />
      <GrantDialog
        row={granting}
        onClose={() => setGranting(null)}
        onDone={() => {
          setGranting(null);
          results.reload();
        }}
      />
    </>
  );
}

// ── Вопросы ────────────────────────────────────────────────────────────────

type TopicDraft = { id: string | null; title: string; quota: string };

function TopicDialog({ draft, onClose, onSaved }: { draft: TopicDraft | null; onClose: () => void; onSaved: () => void }) {
  const [d, setD] = useState<TopicDraft | null>(draft);
  const [error, setError] = useState<string | null>(null);
  if (draft !== null && d === null) setD(draft);
  async function save() {
    if (!d) return;
    setError(null);
    try {
      const quota = Number(d.quota || 0);
      if (d.id) await updateTopic(d.id, { title: d.title, quota });
      else await createTopic(d.title, quota);
      setD(null);
      onSaved();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <ModalSheet size="sm" testId="attestation-topic-dialog" isOpen={draft !== null} onOpenChange={(v) => !v && (setD(null), onClose())}>
      <Modal.CloseTrigger aria-label="Закрыть" />
      <Modal.Header>
        <Modal.Heading className="text-lg font-semibold">{d?.id ? 'Тема' : 'Новая тема'}</Modal.Heading>
      </Modal.Header>
      <Modal.Body className="flex flex-col gap-3">
        <TextField value={d?.title ?? ''} onChange={(v) => d && setD({ ...d, title: v })}>
          <Label>Название</Label>
          <Input data-testid="attestation-topic-title" />
        </TextField>
        <TextField value={d?.quota ?? ''} onChange={(v) => d && setD({ ...d, quota: v.replace(/\D/g, '') })}>
          <Label>Вопросов в тесте</Label>
          <Input inputMode="numeric" data-testid="attestation-topic-quota" />
        </TextField>
        {error && <p className="m-0 text-[13px] text-red-600">{error}</p>}
      </Modal.Body>
      <Modal.Footer className="flex justify-end gap-2">
        <Button variant="tertiary" onPress={() => (setD(null), onClose())}>
          Отмена
        </Button>
        <Button variant="primary" isDisabled={!d?.title.trim()} onPress={() => void save()} data-testid="attestation-topic-save">
          Сохранить
        </Button>
      </Modal.Footer>
    </ModalSheet>
  );
}

type Pic = { name: string; url: string | null };
const NO_PIC: Pic = { name: '', url: null };
type QuestionDraftState = {
  id: string | null;
  topicId: string;
  text: string;
  options: string[];
  correct: number | null;
  explanation: string;
  image: Pic;
  optionImages: Pic[];
};

/** Картинка к вопросу или варианту: кнопка-значок, а выбранная — миниатюра с крестиком. Загружается сразу; в вопрос уходит
    имя файла по «Сохранить». */
function PicPick({ pic, onChange, testId, label }: { pic: Pic; onChange: (p: Pic) => void; testId: string; label: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function pick(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const up = await uploadAttestationImage(file);
      onChange({ name: up.name, url: up.url });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  }
  return (
    <span className="flex shrink-0 items-center gap-1" title={error ?? undefined}>
      <input ref={input} type="file" accept="image/*" hidden onChange={(e) => void pick(e.target.files?.[0])} data-testid={testId + '-input'} />
      {pic.url ? (
        <span className="relative">
          {/* eslint-disable-next-line @next/next/no-img-element -- файл из своего хранилища, размер миниатюры задан */}
          <img src={pic.url} alt="" className="size-9 rounded-lg border border-neutral-200 object-cover" data-testid={testId + '-thumb'} />
          <button
            type="button"
            aria-label={'Убрать картинку: ' + label}
            onClick={() => onChange(NO_PIC)}
            className="absolute -top-1.5 -right-1.5 grid size-4 cursor-pointer place-items-center rounded-full bg-neutral-800 text-white"
            data-testid={testId + '-remove'}
          >
            <X size={10} />
          </button>
        </span>
      ) : (
        <Button isIconOnly size="sm" variant="ghost" aria-label={'Картинка: ' + label} className={'rounded-xl ' + (error ? 'text-red-600' : 'text-neutral-500')} isDisabled={busy} onPress={() => input.current?.click()} data-testid={testId}>
          <ImagePlus size={16} />
        </Button>
      )}
    </span>
  );
}

function QuestionDialog({ draft, topics, onClose, onSaved }: { draft: QuestionDraftState | null; topics: Topic[]; onClose: () => void; onSaved: () => void }) {
  const [d, setD] = useState<QuestionDraftState | null>(draft);
  const [error, setError] = useState<string | null>(null);
  if (draft !== null && d === null) setD(draft);
  const ready = !!d && !!d.topicId && !!d.text.trim() && d.options.every((o) => o.trim()) && d.correct !== null;
  async function save() {
    if (!d || d.correct === null) return;
    setError(null);
    const body = {
      topicId: d.topicId,
      text: d.text,
      options: d.options,
      correct: d.correct,
      explanation: d.explanation,
      image: d.image.name,
      optionImages: d.optionImages.map((p) => p.name),
    };
    try {
      if (d.id) await updateQuestion(d.id, body);
      else await createQuestion(body);
      setD(null);
      onSaved();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  const close = () => (setD(null), onClose());
  return (
    <ModalSheet size="lg" testId="attestation-question-dialog" isOpen={draft !== null} onOpenChange={(v) => !v && close()}>
      <Modal.CloseTrigger aria-label="Закрыть" />
      <Modal.Header>
        <Modal.Heading className="text-lg font-semibold">{d?.id ? 'Вопрос' : 'Новый вопрос'}</Modal.Heading>
      </Modal.Header>
      <Modal.Body className="flex flex-col gap-3">
        <Picker
          label="Тема"
          showLabel
          value={d?.topicId ?? null}
          options={topics.map((t) => ({ id: t.id, label: t.title }))}
          onChange={(v) => d && setD({ ...d, topicId: v })}
          testId="attestation-question-topic"
        />
        <div className="flex items-end gap-2">
          <TextField className="flex-1" value={d?.text ?? ''} onChange={(v) => d && setD({ ...d, text: v })}>
            <Label>Вопрос</Label>
            <TextArea rows={3} data-testid="attestation-question-text" />
          </TextField>
          {d && <PicPick pic={d.image} onChange={(p) => setD({ ...d, image: p })} label="вопрос" testId="attestation-question-image" />}
        </div>
        <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
          <legend className="mb-1 text-[13px] font-medium">Варианты ответа</legend>
          {[0, 1, 2, 3].map((k) => (
            <div key={k} className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => d && setD({ ...d, correct: k })}
                aria-label={`Верный: ${LETTERS[k]}`}
                aria-pressed={d?.correct === k}
                data-testid={'attestation-question-correct-' + k}
                className={
                  'grid size-9 shrink-0 cursor-pointer place-items-center rounded-full border text-[13px] font-semibold ' +
                  (d?.correct === k ? 'border-green-600 bg-green-600 text-white' : 'border-neutral-300 bg-white text-neutral-600')
                }
              >
                {LETTERS[k]}
              </button>
              <TextField
                aria-label={`Вариант ${LETTERS[k]}`}
                className="flex-1"
                value={d?.options[k] ?? ''}
                onChange={(v) => d && setD({ ...d, options: d.options.map((o, i) => (i === k ? v : o)) })}
              >
                <Input data-testid={'attestation-question-option-' + k} />
              </TextField>
              {d && (
                <PicPick
                  pic={d.optionImages[k]}
                  onChange={(p) => setD({ ...d, optionImages: d.optionImages.map((o, i) => (i === k ? p : o)) })}
                  label={`вариант ${LETTERS[k]}`}
                  testId={'attestation-question-option-image-' + k}
                />
              )}
            </div>
          ))}
        </fieldset>
        <TextField value={d?.explanation ?? ''} onChange={(v) => d && setD({ ...d, explanation: v })}>
          <Label>Пояснение к разбору</Label>
          <TextArea rows={2} placeholder="Правила ITTF, п. …" data-testid="attestation-question-explanation" />
        </TextField>
        {error && <p className="m-0 text-[13px] text-red-600">{error}</p>}
      </Modal.Body>
      <Modal.Footer className="flex justify-end gap-2">
        <Button variant="tertiary" onPress={close}>
          Отмена
        </Button>
        <Button variant="primary" isDisabled={!ready} onPress={() => void save()} data-testid="attestation-question-save">
          Сохранить
        </Button>
      </Modal.Footer>
    </ModalSheet>
  );
}

function ConfirmDelete({ label, onConfirm, testId }: { label: string; onConfirm: () => void; testId: string }) {
  return (
    <AlertDialog>
      <Button isIconOnly size="sm" variant="ghost" aria-label="Удалить" className="rounded-xl text-neutral-500" data-testid={testId}>
        <Trash2 size={15} />
      </Button>
      <AlertSheet testId={testId + '-confirm'}>
        <AlertDialog.Header>
          <AlertDialog.Heading>Удалить «{label.length > 60 ? label.slice(0, 60) + '…' : label}»?</AlertDialog.Heading>
        </AlertDialog.Header>
        <AlertDialog.Footer>
          <Button slot="close" variant="tertiary">
            Отмена
          </Button>
          <Button slot="close" variant="danger" onPress={onConfirm} data-testid={testId + '-ok'}>
            Удалить
          </Button>
        </AlertDialog.Footer>
      </AlertSheet>
    </AlertDialog>
  );
}

export function AttestationQuestions() {
  const admin = useAttestationAdmin();
  const [picked, setPicked] = useState<string | null>(null);
  const topics = admin.data?.topics ?? [];
  const current = picked && topics.some((t) => t.id === picked) ? picked : topics[0]?.id ?? null;
  const qs = useQuestions(current);
  const [topicDraft, setTopicDraft] = useState<TopicDraft | null>(null);
  const [questionDraft, setQuestionDraft] = useState<QuestionDraftState | null>(null);
  const reloadAll = () => {
    admin.reload();
    qs.reload();
  };

  const columns: DataColumn<Question>[] = [
    { id: 'text', label: 'Вопрос', rowHeader: true, render: (q) => <span className="font-medium">{q.text}</span> },
    { id: 'correct', label: 'Верный', className: 'w-[32%]', render: (q) => <span className="text-green-700">{LETTERS[q.correct]}. {q.options[q.correct]}</span> },
    {
      id: 'actions',
      label: '',
      align: 'right',
      className: 'w-28',
      render: (q) => (
        <span className="flex justify-end gap-1">
          <Button
            isIconOnly
            size="sm"
            variant="ghost"
            aria-label="Изменить"
            className="rounded-xl text-neutral-500"
            onPress={() =>
              setQuestionDraft({
                id: q.id,
                topicId: q.topicId,
                text: q.text,
                options: [...q.options],
                correct: q.correct,
                explanation: q.explanation,
                image: { name: q.image, url: q.imageUrl },
                optionImages: [0, 1, 2, 3].map((k) => ({ name: q.optionImages[k] ?? '', url: q.optionImageUrls[k] ?? null })),
              })
            }
            data-testid="attestation-question-edit"
          >
            <Pencil size={15} />
          </Button>
          <ConfirmDelete label={q.text} onConfirm={() => void deleteQuestion(q.id).then(reloadAll)} testId="attestation-question-delete" />
        </span>
      ),
    },
  ];

  return (
    <div className="grid h-full min-h-0 grid-cols-[18rem_minmax(0,1fr)] max-md:grid-cols-1" data-testid="attestation-bank">
      <aside className="flex min-h-0 flex-col border-r border-neutral-200 max-md:border-r-0 max-md:border-b">
        <div className="flex items-center justify-between gap-2 border-b border-neutral-200 px-4 py-3">
          <span className="text-[13px] font-semibold" data-testid="attestation-bank-total">
            В тесте: {admin.data?.total ?? 0}
          </span>
          <Button size="sm" variant="secondary" className="rounded-xl" onPress={() => setTopicDraft({ id: null, title: '', quota: '' })} data-testid="attestation-topic-add">
            <Plus size={14} /> Тема
          </Button>
        </div>
        <ul className="m-0 flex min-h-0 flex-1 list-none flex-col overflow-y-auto p-2" data-testid="attestation-topics">
          {topics.map((t) => (
            <li key={t.id}>
              <div
                className={'group flex items-center gap-2 rounded-xl px-3 py-2.5 ' + (t.id === current ? 'bg-brand-50' : 'hover:bg-neutral-50')}
                data-testid="attestation-topic"
                data-title={t.title}
              >
                <button type="button" onClick={() => setPicked(t.id)} className="flex min-w-0 flex-1 cursor-pointer flex-col items-start text-left">
                  <span className="w-full truncate text-[14px] font-medium">{t.title}</span>
                  <span className={'text-[12px] tabular-nums ' + (t.questions < t.quota ? 'text-red-600' : 'text-neutral-500')} data-testid="attestation-topic-counts">
                    {t.quota} в тесте · {t.questions} в базе
                  </span>
                </button>
                <Button
                  isIconOnly
                  size="sm"
                  variant="ghost"
                  aria-label="Изменить тему"
                  className="rounded-xl text-neutral-500"
                  onPress={() => setTopicDraft({ id: t.id, title: t.title, quota: String(t.quota) })}
                  data-testid="attestation-topic-edit"
                >
                  <Pencil size={14} />
                </Button>
                <ConfirmDelete label={t.title} onConfirm={() => void deleteTopic(t.id).then(reloadAll)} testId="attestation-topic-delete" />
              </div>
            </li>
          ))}
          {admin.data && !topics.length && <li className="px-3 py-4 text-[13px] text-neutral-500">Тем нет</li>}
        </ul>
      </aside>
      <section className="flex min-h-0 min-w-0 flex-col">
        <DataTable
          ariaLabel="Вопросы темы"
          testId="attestation-questions"
          rows={current ? qs.data ?? [] : []}
          columns={columns}
          getId={(q) => q.id}
          loading={!!current && !qs.data && !qs.error}
          error={qs.error}
          empty={current ? 'Вопросов нет' : 'Сначала заведите тему'}
          search={{ placeholder: 'Текст вопроса', text: (q) => q.text, testId: 'attestation-questions-search' }}
          actions={
            <Button
              variant="primary"
              className="rounded-xl"
              isDisabled={!current}
              onPress={() =>
                current &&
                setQuestionDraft({ id: null, topicId: current, text: '', options: ['', '', '', ''], correct: null, explanation: '', image: NO_PIC, optionImages: [NO_PIC, NO_PIC, NO_PIC, NO_PIC] })
              }
              data-testid="attestation-question-add"
            >
              <Plus size={15} /> Вопрос
            </Button>
          }
          rowProps={(q) => ({ 'data-testid': 'attestation-question-row', 'data-text': q.text })}
        />
      </section>
      <TopicDialog draft={topicDraft} onClose={() => setTopicDraft(null)} onSaved={() => (setTopicDraft(null), reloadAll())} />
      <QuestionDialog draft={questionDraft} topics={topics} onClose={() => setQuestionDraft(null)} onSaved={() => (setQuestionDraft(null), reloadAll())} />
    </div>
  );
}

// ── Настройки ──────────────────────────────────────────────────────────────

const FIELDS: { key: keyof AttestationSettings; label: string }[] = [
  { key: 'validityMonths', label: 'Срок допуска, месяцев' },
  { key: 'passScore', label: 'Проходной балл' },
  { key: 'attempts', label: 'Попыток' },
  { key: 'minutes', label: 'Время на тест, минут' },
  { key: 'remindDays', label: 'Напоминание, дней до конца срока' },
];

export function AttestationSettingsForm() {
  const admin = useAttestationAdmin();
  const [draft, setDraft] = useState<Record<string, string> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const s = admin.data?.settings;
  if (!s) return null;
  const value = (k: keyof AttestationSettings) => draft?.[k] ?? String(s[k]);
  const changed = !!draft && FIELDS.some((f) => draft[f.key] !== undefined && draft[f.key] !== String(s[f.key]));
  async function save() {
    if (!draft) return;
    setError(null);
    try {
      await saveAttestationSettings(Object.fromEntries(Object.entries(draft).map(([k, v]) => [k, Number(v)])));
      setDraft(null);
      setSaved(true);
      admin.reload();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <div className="h-full min-h-0 overflow-y-auto bg-neutral-100 p-4 md:bg-transparent">
      <section className={CARD + ' max-w-xl gap-4 p-5'} data-testid="attestation-settings">
        {FIELDS.map((f) => (
          <TextField
            key={f.key}
            value={value(f.key)}
            onChange={(v) => {
              setSaved(false);
              setDraft({ ...(draft ?? {}), [f.key]: v.replace(/\D/g, '') });
            }}
            className="flex items-center justify-between gap-4"
          >
            <Label className="text-[14px]">{f.label}</Label>
            <Input inputMode="numeric" className="w-28 text-right tabular-nums" data-testid={'attestation-setting-' + f.key} />
          </TextField>
        ))}
        {error && <p className="m-0 text-[13px] text-red-600">{error}</p>}
        <div className="flex items-center justify-end gap-3">
          {saved && <span className="text-[13px] text-green-700" data-testid="attestation-settings-saved">Сохранено</span>}
          <Button variant="tertiary" isDisabled={!changed} onPress={() => setDraft(null)}>
            Отменить
          </Button>
          <Button variant="primary" isDisabled={!changed} onPress={() => void save()} data-testid="attestation-settings-save">
            Сохранить
          </Button>
        </div>
      </section>
    </div>
  );
}
