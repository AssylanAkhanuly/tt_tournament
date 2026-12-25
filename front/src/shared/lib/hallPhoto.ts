/** Снимок соревнования, у которого нет своего, — по id, всегда один и тот же. ✳ 20.12.2026 — настоящие снимки с соревнований
 *  федерации и WTT Contender Almaty 2026 вместо нарисованных залов. ✳ 25.12.2026 — файлы заменены оригиналами из альбомов
 *  федерации (чемпионат РК, март 2026; Евразийская лига, март 2026; ТОП-12, 2024) в 2880 px: прежние были пережаты и размыты. */
const PHOTOS = ['/landing/copy/arena.webp', '/landing/more/gallery.webp', '/landing/copy/rally.webp', '/landing/more/competitions.webp', '/landing/page/hall.webp', '/landing/more/rating.webp', '/landing/page/rally.webp', '/landing/copy/umpire.webp'];
export function hallPhoto(id: string): string {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PHOTOS[h % PHOTOS.length];
}
