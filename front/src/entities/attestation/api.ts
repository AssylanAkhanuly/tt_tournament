/* Аттестация судей — транспорт и модель ✳ (08.12.2026; REFEREES.md «Аттестация»). Единственное место, где фронт
   ходит в `/api/attestation/`. Балл, срок допуска, попытки и сгорание считает сервер; экран только показывает. */

import { useLoad } from '@/shared/lib/useLoad';

export type ClearanceState = 'none' | 'valid' | 'expiring' | 'expired';
export type Clearance = { state: ClearanceState; validUntil: string | null };
export type AttemptStatus = 'in_progress' | 'passed' | 'failed' | 'lost';

export type AttestationSettings = { validityMonths: number; passScore: number; attempts: number; minutes: number; remindDays: number };

export type Attempt = { id: string; status: AttemptStatus; startedAt: string | null; finishedAt: string | null; score: number | null; total: number; passScore: number };

/** Строка разбора: вопрос, варианты, верный, свой ответ, пояснение. */
export type ReviewItem = { id: string; topic: string; text: string; options: string[]; correct: number; answer: number | null; explanation: string; image?: string | null; optionImages?: (string | null)[] };

export type MyAttestation = {
  settings: AttestationSettings;
  total: number;
  topics: { title: string; quota: number; questions: number }[];
  clearance: Clearance;
  canApply: boolean;
  attemptsLeft: number;
  history: Attempt[];
  last: (Attempt & { review: ReviewItem[] }) | null;
};

/** Идущий тест: вопросы без верных ответов и срок. */
/** Вопрос идущего теста. `image` — картинка к вопросу, `optionImages` — картинки вариантов (по номеру, `null` — без
    картинки); в базе их пока нет, экран уже умеет: картинка вопроса — под текстом, варианты с картинками — плитками. */
export type ExamQuestion = { id: string; topic: string; text: string; options: string[]; image?: string | null; optionImages?: (string | null)[] };
export type RunningTest = { attempt: Attempt; deadline: string; questions: ExamQuestion[] };
export type TestResult = Attempt & { review: ReviewItem[] };

export type Topic = { id: string; title: string; quota: number; sort: number; questions: number };
/** Вопрос базы у администратора: `image` / `optionImages` — имена файлов в хранилище (их и отправляют обратно),
    `imageUrl` / `optionImageUrls` — адреса для показа. */
export type Question = {
  id: string;
  topicId: string;
  text: string;
  options: string[];
  correct: number;
  explanation: string;
  image: string;
  optionImages: string[];
  imageUrl: string | null;
  optionImageUrls: (string | null)[];
};
export type AttestationAdmin = { settings: AttestationSettings; topics: Topic[]; total: number };
export type ResultRow = {
  id: string;
  name: string;
  avatar: string | null;
  region: string;
  clearance: Clearance;
  attemptsLeft: number;
  attempts: number;
  last: Attempt | null;
};

/** Отказ сервера: `detail` или первая ошибка поля (`{text: ["…"]}`). */
async function call<T>(url: string, method = 'GET', data?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    credentials: 'include',
    headers: data === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: data === undefined ? undefined : JSON.stringify(data),
  });
  if (res.status === 204) return undefined as T;
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const field = Object.values(body).find((v) => Array.isArray(v)) as string[] | undefined;
    throw new Error(typeof body.detail === 'string' ? body.detail : field?.[0] ?? `Ошибка (${res.status})`);
  }
  return body as T;
}

const A = '/api/attestation/';

export const fetchMyAttestation = () => call<MyAttestation>(A + 'me/');
export const startAttestation = () => call<RunningTest>(A + 'me/start/', 'POST', {});
export const finishAttestation = (attempt: string, answers: Record<string, number>) => call<TestResult>(A + 'me/finish/', 'POST', { attempt, answers });

export const fetchAttestationAdmin = () => call<AttestationAdmin>(A + 'admin/');
export const saveAttestationSettings = (s: Partial<AttestationSettings>) => call<AttestationSettings>(A + 'settings/', 'PATCH', s);
export const createTopic = (title: string, quota: number) => call<Topic>(A + 'topics/', 'POST', { title, quota });
export const updateTopic = (id: string, patch: { title?: string; quota?: number }) => call<Topic>(`${A}topics/${id}/`, 'PATCH', patch);
export const deleteTopic = (id: string) => call<void>(`${A}topics/${id}/`, 'DELETE');
export const fetchQuestions = (topic: string) => call<Question[]>(`${A}questions/?topic=${topic}`);
export type QuestionDraft = Omit<Question, 'id' | 'imageUrl' | 'optionImageUrls'>;
export const createQuestion = (q: QuestionDraft) => call<Question>(A + 'questions/', 'POST', q);
export const updateQuestion = (id: string, q: QuestionDraft) => call<Question>(`${A}questions/${id}/`, 'PATCH', q);
export const deleteQuestion = (id: string) => call<void>(`${A}questions/${id}/`, 'DELETE');
/** Загрузить картинку к вопросу или варианту: имя для вопроса и адрес для показа. */
export async function uploadAttestationImage(file: File): Promise<{ name: string; url: string }> {
  const form = new FormData();
  form.append('image', file);
  const res = await fetch(A + 'images/', { method: 'POST', credentials: 'include', body: form });
  const body = (await res.json().catch(() => ({}))) as { name?: string; url?: string; detail?: string };
  if (!res.ok || !body.name || !body.url) throw new Error(body.detail ?? `Ошибка (${res.status})`);
  return { name: body.name, url: body.url };
}
export const fetchAttestationResults = () => call<ResultRow[]>(A + 'results/');
export const grantAttempt = (id: string, note: string) => call<ResultRow>(`${A}results/${id}/grant/`, 'POST', { note });

export const useMyAttestation = () => useLoad(fetchMyAttestation, 'attestation-me');
export const useAttestationAdmin = () => useLoad(fetchAttestationAdmin, 'attestation-admin');
export const useAttestationResults = () => useLoad(fetchAttestationResults, 'attestation-results');
export const useQuestions = (topic: string | null) => useLoad(() => (topic ? fetchQuestions(topic) : Promise.resolve([])), 'questions-' + (topic ?? ''));

export const CLEARANCE_LABEL: Record<ClearanceState, string> = {
  none: 'Не аттестован',
  valid: 'Действует',
  expiring: 'Истекает',
  expired: 'Просрочена',
};

export const ATTEMPT_LABEL: Record<AttemptStatus, string> = {
  in_progress: 'Идёт',
  passed: 'Сдан',
  failed: 'Не сдан',
  lost: 'Попытка сгорела',
};

export const dmy = (day: string | null) => (day ? day.slice(0, 10).split('-').reverse().join('.') : '—');
