/* Уменьшить снимок перед отправкой ✳ (12.12.2026, просьба владельца продукта; SITE.md «Новости»). Функции Vercel
   принимают тело запроса до 4,5 МБ, а снимок с телефона бывает и 12 — на проде он не прошёл бы. Заодно читателю не
   уезжает картинка в 6000 px. Считает браузер: большая сторона — до 2400 px, дальше WebP (нет его у браузера — JPEG),
   при нужде — сильнее сжатие и меньше сторона. Небольшой файл уходит как есть, прозрачность сохраняется. */

/** Запас до предела Vercel: в теле есть ещё границы формы и имя файла. */
const MAX_BYTES = 4 * 1024 * 1024;
/** Снимок меньше этого и в пределах стороны не трогаем — незачем пережимать. */
const FINE_BYTES = 1.5 * 1024 * 1024;
const MAX_SIDE = 2400;

export async function shrinkImage(file: File): Promise<File> {
  let bitmap: ImageBitmap;
  try {
    // Поворот из EXIF применяется здесь: у нового файла меток уже нет.
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    // Не картинка или формат браузеру незнаком — пусть ответит сервер, у него и текст ошибки.
    return file;
  }
  try {
    const side = Math.max(bitmap.width, bitmap.height);
    if (file.size <= FINE_BYTES && side <= MAX_SIDE) return file;
    for (const [limit, quality] of [[MAX_SIDE, 0.86], [MAX_SIDE, 0.74], [1800, 0.74], [1400, 0.66]] as const) {
      const blob = await draw(bitmap, Math.min(1, limit / side), quality);
      if (!blob || blob.size > MAX_BYTES) continue;
      // Пережатие вышло не легче исходника, а тот проходит и так — отправляем исходник.
      if (blob.size >= file.size && file.size <= MAX_BYTES) return file;
      return new File([blob], file.name.replace(/\.[^.]+$/, '') + (blob.type === 'image/webp' ? '.webp' : '.jpg'), { type: blob.type });
    }
    return file;
  } finally {
    bitmap.close();
  }
}

async function draw(bitmap: ImageBitmap, scale: number, quality: number): Promise<Blob | null> {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.imageSmoothingQuality = 'high';
  const encode = (type: string) => new Promise<Blob | null>((done) => canvas.toBlob(done, type, quality));
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const webp = await encode('image/webp');
  // Safari WebP не пишет и молча отдаёт PNG — тогда JPEG; прозрачного у него нет, подложка белая.
  if (webp?.type === 'image/webp') return webp;
  ctx.globalCompositeOperation = 'destination-over';
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  return encode('image/jpeg');
}
