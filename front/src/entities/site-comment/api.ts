/* Комментарии к материалам сайта ✳ (12.12.2026, SITE.md «Комментарии») — транспорт кабинета администратора
   федерации. Единственное место, где фронт ходит в `/api/site/comments/`. */

import { request, send } from '@/shared/lib/http';

export type CommentObject = 'news' | 'document';

export type Comment = { id: string; parent: string | null; author: string; avatar: string | null; mine: boolean; text: string; createdAt: string };

type Raw = Omit<Comment, 'createdAt'> & { created_at: string };
const toComment = ({ created_at, ...r }: Raw): Comment => ({ ...r, createdAt: created_at });

export const fetchComments = async (type: CommentObject, id: string) =>
  (await request<Raw[]>('/api/site/comments/?' + new URLSearchParams({ type, id }).toString())).map(toComment);

/** Новый комментарий или ответ (`parent`); возвращает весь список материала. */
export const addComment = async (type: CommentObject, id: string, text: string, parent: string | null) =>
  (await send<Raw[]>('/api/site/comments/', 'POST', { type, id, text, parent })).map(toComment);

export const deleteComment = (id: string) => send<void>(`/api/site/comments/${id}/`, 'DELETE');
