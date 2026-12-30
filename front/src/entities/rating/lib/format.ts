import { eachName } from '@/shared/lib/side';

/* Показ рейтинговых чисел. Формат задан п. 6.4 Положения: два знака после
   запятой, разделитель — запятая. Одно место на весь фронт, иначе в одном
   экране окажется «20.4», а в соседнем «20,40». */

/** Рейтинг как 20,36. */
export const num2 = (x: number): string => x.toFixed(2).replace('.', ',');

/** Изменение со знаком: +0,36 и −0,18 (минус типографский, не дефис). */
export const signed2 = (x: number): string =>
  (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x).toFixed(2).replace('.', ',');

/** Коэффициент как 1,20 — те же правила, что у рейтинга. */
export const coeff = (x: number | null): string => (x === null ? '—' : x.toFixed(2).replace('.', ','));

/** Подпись с сервера без ссылки на пункт: «Стартовое значение (п. 6, 17)» →
    «Стартовое значение». Ссылок на пункты документов в интерфейсе нет
    ✳ (10.09.2026), а подписи сервер отдаёт те же, что и админке. */
export const plainLabel = (label: string): string => label.replace(/\s*\(п\.[^)]*\)/g, '').trim();

/** «Ахметов Ерлан Серикович» → «АХМЕТОВ Ерлан Серикович» ✳ (15.09.2026,
    замечания федерации): фамилия прописными. Фамилия — первое слово, так имя и
    хранится. Строка не с буквы (служебная метка) остаётся как есть. */
export const fio = (name: string): string => eachName(name, fioOne);

const fioOne = (name: string): string => {
  const s = name.trim();
  const gap = s.search(/\s/);
  const surname = gap < 0 ? s : s.slice(0, gap);
  if (!/^\p{L}/u.test(surname)) return s;
  return surname.toLocaleUpperCase('ru-RU') + (gap < 0 ? '' : s.slice(gap));
};

/** Дата ДД.ММ.ГГГГ из ISO. Пустая строка, если даты нет. */
export const ruDate = (iso: string | null): string => {
  if (!iso) return '';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return d && m && y ? d + '.' + m + '.' + y : '';
};

/** Дата и время по местному времени: «03.11.2026, 14:05». Для отметок времени
    (`published_at`, `created_at`) — их сервер отдаёт в UTC. */
export const ruDateTime = (iso: string | null): string => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};
