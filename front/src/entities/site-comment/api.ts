/* Комментарии под новостью ✳ (12.12.2026, SITE.md «Комментарии») — транспорт страницы новости и кабинета администратора.
   Единственное место, где фронт ходит в `/api/site/comments/`. */

import { request, send } from '@/shared/lib/http';

export type Comment = { id: string; parent: string | null; author: string; avatar: string | null; /** Свой или смотрит администратор. */ canDelete: boolean; text: string; createdAt: string };

type Raw = Omit<Comment, 'createdAt' | 'canDelete'> & { created_at: string; can_delete: boolean };
const toComment = ({ created_at, can_delete, ...r }: Raw): Comment => ({ ...r, createdAt: created_at, canDelete: can_delete });

export const fetchComments = async (news: string) => (await request<Raw[]>('/api/site/comments/?news=' + encodeURIComponent(news))).map(toComment);

/** Новый комментарий или ответ (`parent`); возвращает весь список новости. */
export const addComment = async (news: string, text: string, parent: string | null) => (await send<Raw[]>('/api/site/comments/', 'POST', { news, text, parent })).map(toComment);

export const deleteComment = (id: string) => send<void>(`/api/site/comments/${id}/`, 'DELETE');
