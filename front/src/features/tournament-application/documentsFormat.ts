/* Общее для блоков документов к заявке ✳ (09.12.2026). */

export { useApplicationDocuments } from '@/entities/tournament';

export const dmyOf = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('ru-RU') : '');
