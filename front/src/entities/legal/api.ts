/* Шаблоны документов ✳ (30.11.2026, роль 25 «Юрист», flows/25 Э25.4): транспорт и модель. Единственное
   место, где фронт ходит в `/api/legal/`. Прежние версии и кто загрузил — только юристу и администратору
   (сервер их другим не отдаёт). */

import { request, str, strOrNull, type Raw } from '@/shared/lib/http';

export type TemplateVersion = { id: string; name: string; uploadedAt: string | null; uploadedBy: string };
export type DocumentTemplate = { kind: string; title: string; current: TemplateVersion | null; versions: TemplateVersion[] };

const version = (v: Raw): TemplateVersion => ({ id: str(v.id), name: str(v.name), uploadedAt: strOrNull(v.uploaded_at), uploadedBy: str(v.uploaded_by) });

const templates = (list: Raw[]): DocumentTemplate[] =>
  list.map((t) => ({
    kind: str(t.kind),
    title: str(t.title),
    current: t.current ? version(t.current as Raw) : null,
    versions: ((t.versions as Raw[]) ?? []).map(version),
  }));

export const fetchTemplates = async () => templates(await request<Raw[]>('/api/legal/templates/'));

export async function uploadTemplate(kind: string, file: File) {
  const form = new FormData();
  form.append('file', file);
  return templates(await request<Raw[]>(`/api/legal/templates/${kind}/`, { method: 'POST', body: form }));
}

/** Адрес файла версии — скачивание ведёт браузер (`downloadFile`). */
export const templateFileUrl = (id: string) => `/api/legal/templates/versions/${id}/file/`;
