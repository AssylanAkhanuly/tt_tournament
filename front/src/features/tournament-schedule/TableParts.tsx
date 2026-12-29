'use client';

/* Части «Столов», общие у турнира и тура Лиги ✳ (30.12.2026): столешница (кромка, средняя линия вдоль, сетка поперёк), панель
   списка сбоку и цифры счёта. */

export const NUM = 'font-[family-name:var(--font-jersey)] font-extrabold tracking-tighter tabular-nums leading-none';

/** Столешница. `onOpen` есть — это кнопка «Внести счёт», обведена персиковой рамкой ✳ (27.12.2026, просьба владельца
 *  продукта); нет — просто рисунок. */
const TABLETOP =
  'relative block aspect-[2.2/1] w-full overflow-hidden rounded-lg border-0 p-0 text-left font-[inherit] bg-[linear-gradient(160deg,var(--color-qtt-blue),var(--color-brand-700))] shadow-[0_8px_20px_color-mix(in_srgb,var(--color-brand-900)_22%,transparent)]';
export function Tabletop({ label, onOpen, children }: { label: string; onOpen?: () => void; children: React.ReactNode }) {
  const lines = (
    <>
        <div aria-hidden className="absolute inset-2 rounded-sm border-2 border-white/85" />
        <div aria-hidden className="absolute inset-x-2 top-1/2 h-px -translate-y-1/2 bg-white/60" />
        <div aria-hidden className="absolute inset-y-0 left-1/2 w-1.5 -translate-x-1/2 bg-[repeating-linear-gradient(0deg,color-mix(in_srgb,white_85%,transparent)_0_2px,transparent_2px_5px)] shadow-[0_0_0_1px_color-mix(in_srgb,var(--color-brand-950)_40%,transparent)]" />
    </>
  );
  if (!onOpen)
    return (
      <div className={TABLETOP}>
        {lines}
        {children}
      </div>
    );
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onOpen}
      className={TABLETOP + ' cursor-pointer ring-3 ring-qtt-peach ring-offset-2 ring-offset-(--bg) transition hover:ring-5 hover:brightness-110 focus-visible:ring-5 focus-visible:outline-none'}
      data-testid="table-score"
    >
      {lines}
      {children}
    </button>
  );
}

export function Panel({ title, testId, children }: { title: string; testId: string; children: React.ReactNode }) {
  return (
    <section className="flex min-h-0 flex-col overflow-hidden rounded-3xl glass" data-testid={testId}>
      {/* Высота — как у полосы поиска слева (61 px с чертой): черты под заголовками сходятся в одну линию. */}
      <h2 className="m-0 flex h-[61px] shrink-0 items-center border-b border-neutral-200 px-4 text-[14px] font-semibold">{title}</h2>
      <div className="min-h-0 flex-1 md:overflow-y-auto">{children}</div>
    </section>
  );
}

