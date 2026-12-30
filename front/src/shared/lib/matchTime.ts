/** Время матча по Алматы: «15 дек, 10:30». */
export const matchTime = (iso: string) =>
  new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Almaty' }).format(new Date(iso)).replace('.', '');
