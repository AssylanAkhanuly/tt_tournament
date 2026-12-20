/* Удостоверение личности РК — условная картинка, лицевая и оборотная сторона ✳ (21.12.2026, образец владельца продукта —
   плоская стоковая иллюстрация; её саму не берём — платная и с водяным знаком). Нарисована fal.ai (nano-banana 2.1, фон снят
   BiRefNet), `public/register/id-front|back.webp`: без текста, герба и данных — поля полосками, человек условный. */

/** Обе стороны рядом. */
export function IdCardSample() {
  return (
    <span className="grid w-full grid-cols-2 items-center gap-3" aria-hidden>
      {/* eslint-disable-next-line @next/next/no-img-element -- статичная картинка-подсказка */}
      <img src="/register/id-front.webp" alt="" className="h-auto w-full drop-shadow-[0_10px_18px_rgb(12_20_57/0.2)]" />
      {/* eslint-disable-next-line @next/next/no-img-element -- статичная картинка-подсказка */}
      <img src="/register/id-back.webp" alt="" className="h-auto w-full drop-shadow-[0_10px_18px_rgb(12_20_57/0.2)]" />
    </span>
  );
}
