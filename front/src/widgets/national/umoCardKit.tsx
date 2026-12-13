'use client';

/* Общие части карты состояния УМО ✳ (06.12.2026): блоки, веса, состояния, цвета и мелкие компоненты — ими пользуются
   карта (`UmoCard.tsx`) и вид «тело» (`UmoBody.tsx`). Цвета — классы целиком: Tailwind собирает только написанные. */

import { ToggleButton, ToggleButtonGroup } from '@heroui/react';
import type { ReactNode } from 'react';

import { dmy, type UmoCard, type UmoCardData, type UmoExam } from '@/entities/national';

export const BLOCKS = ['nutrition', 'oxygen', 'load', 'support', 'immune', 'vision', 'heart', 'liver', 'water'] as const;
/** Веса — те же, что на сервере (`WEIGHTS`), для полосы «Насколько блок важен»; врач пометил их предварительными. */
export const WEIGHTS: Record<string, number> = { load: 1.5, support: 1.5, nutrition: 1.25, vision: 1.25, oxygen: 1, immune: 1, water: 0.75, liver: 0.5 };
/** Вопрос блока — из карты врача («Девять блоков состояния»). */
export const QUESTION: Record<string, string> = {
  nutrition: 'Хватает ли топлива для длинных матчей',
  oxygen: 'Выносливость на турнире',
  load: 'Концентрация, срывы, перетренированность',
  support: 'Травматизм и хронические боли',
  immune: 'Частота болезней и потерянные дни',
  vision: 'Реакция на быстрый мяч',
  heart: 'Можно ли нагружать дальше',
  liver: 'Безопасность добавок и препаратов',
  water: 'Гидратация и электролиты',
};

export type Tone = 'ok' | 'watch' | 'act' | 'none';
export const STATUS: Record<string, { label: string; tone: Tone }> = {
  ok: { label: 'в норме', tone: 'ok' },
  watch: { label: 'внимание', tone: 'watch' },
  act: { label: 'вмешательство', tone: 'act' },
  cleared: { label: 'допуск', tone: 'ok' },
  checkup: { label: 'дообследование', tone: 'act' },
};
export const LEVEL: Record<string, { label: string; tone: Tone }> = {
  none: { label: 'находок нет', tone: 'ok' },
  minor: { label: 'незначительно', tone: 'watch' },
  moderate: { label: 'умеренно', tone: 'watch' },
  major: { label: 'значимо', tone: 'act' },
};
/** Зоны опоры и движения — как на фигуре карты врача; x, y — точка на фигуре `Body` (viewBox 120 × 160). */
export const ZONES: { id: string; label: string; x: number; y: number }[] = [
  { id: 'neck', label: 'Шея и грудной отдел', x: 60, y: 34 },
  { id: 'shoulder', label: 'Плечо и рабочая рука', x: 46, y: 42 },
  { id: 'back', label: 'Поясница и таз', x: 60, y: 76 },
  { id: 'knee', label: 'Колено и стопа', x: 47, y: 116 },
];
export const SUPPORT_LINES = [
  { id: 'history', label: 'Анамнез' },
  { id: 'pain', label: 'Жалобы на боль' },
  { id: 'posture', label: 'Осанка' },
] as const;

/* Цвета состояния — классы целиком (Tailwind собирает только написанные). */
export const DOT: Record<Tone, string> = { ok: 'bg-emerald-600', watch: 'bg-amber-500', act: 'bg-red-600', none: 'bg-neutral-300' };
export const SOFT: Record<Tone, string> = {
  ok: 'border-emerald-200 bg-emerald-50',
  watch: 'border-amber-200 bg-amber-50',
  act: 'border-red-200 bg-red-50',
  none: 'border-neutral-200 bg-shell-page',
};
export const FILL: Record<Tone, string> = { ok: 'fill-emerald-600', watch: 'fill-amber-500', act: 'fill-red-600', none: 'fill-neutral-400' };
export const BAR: Record<Tone, string> = { ok: 'bg-emerald-600', watch: 'bg-amber-500', act: 'bg-red-600', none: 'bg-neutral-300' };

export const num = (v: number, digits = 1) => v.toLocaleString('ru-RU', { minimumFractionDigits: digits, maximumFractionDigits: digits });
export const examLabel = (i: number, e: UmoExam) => (i === 0 ? 'База · ' : 'Осмотр ' + (i + 1) + ' · ') + dmy(e.date);
export const toneOf = (status: string): Tone => STATUS[status]?.tone ?? 'none';

export function Panel({ title, children, className = '', testId }: { title?: string; children: ReactNode; className?: string; testId?: string }) {
  return (
    <section className={'rounded-2xl border border-neutral-200 bg-shell-page p-5 ' + className} data-testid={testId}>
      {title && <h3 className="m-0 mb-3 text-[15px] font-semibold">{title}</h3>}
      {children}
    </section>
  );
}

export function Pill({ tone, children, testId }: { tone: Tone; children: ReactNode; testId?: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-neutral-200 bg-shell-page px-2.5 py-0.5 text-[12px] font-medium whitespace-nowrap" data-testid={testId} data-tone={tone}>
      <span className={'size-2 rounded-full ' + DOT[tone]} />
      {children}
    </span>
  );
}

/** Фигура игрока у стола (как в карте врача) с точками зон цвета выраженности. */
export function Body({ zones }: { zones: Record<string, { level: string; note: string }> }) {
  return (
    <svg viewBox="0 0 120 160" className="mx-auto h-56 w-auto max-w-full" aria-hidden>
      <g className="stroke-neutral-300" strokeLinecap="round" strokeLinejoin="round" fill="none">
        <path d="M60 34 L60 78" strokeWidth="16" />
        <path d="M54 40 L38 58 L24 52" strokeWidth="8" />
        <path d="M66 40 L80 60 L74 76" strokeWidth="8" />
        <path d="M56 80 L46 116 L38 150" strokeWidth="10" />
        <path d="M64 80 L78 114 L86 150" strokeWidth="10" />
        <path d="M6 151 L114 151" strokeWidth="1.5" />
      </g>
      <circle cx="60" cy="18" r="11" className="fill-neutral-300" />
      <circle cx="17" cy="48" r="8" className="fill-brand-600" />
      {ZONES.map((z) => {
        const level = zones[z.id]?.level;
        return <circle key={z.id} cx={z.x} cy={z.y} r="4.5" strokeWidth="2" className={'stroke-white ' + FILL[level ? LEVEL[level].tone : 'none']} />;
      })}
    </svg>
  );
}

/** Показатель кольцом — доля от 100. */
export function Ring({ value }: { value: number | null }) {
  const r = 44;
  const c = 2 * Math.PI * r;
  const share = value === null ? 0 : Math.max(0, Math.min(1, value / 100));
  return (
    <div className="relative size-32 shrink-0">
      <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden>
        <circle cx="50" cy="50" r={r} fill="none" strokeWidth="9" className="stroke-neutral-200" />
        <circle cx="50" cy="50" r={r} fill="none" strokeWidth="9" strokeLinecap="round" strokeDasharray={`${c * share} ${c}`} className="stroke-brand-600" />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-[28px] leading-none font-semibold tabular-nums" data-testid="umo-card-total">
          {value === null ? '—' : num(value)}
        </span>
        <span className="mt-1 text-[11px] text-neutral-500">из 100</span>
      </div>
    </div>
  );
}

/* ── Черновик карты врача ✳ 06.12.2026 — общий у правки «на теле» и предпросмотра. ── */

export type Draft = Omit<UmoCardData, 'blocks'> & { blocks: Record<string, { score: string; status: string; note: string }> };

export const emptyDraft = (): Draft => ({
  blocks: Object.fromEntries(BLOCKS.map((c) => [c, { score: '', status: '', note: '' }])),
  support: { history: '', pain: '', posture: '', zones: Object.fromEntries(ZONES.map((z) => [z.id, { level: '', note: '' }])) },
  main: '',
  watch: '',
  actions: '',
  plan: [],
  clearanceUntil: '',
  loadLimit: '',
  limitUntil: '',
});
export const draftOf = (card: UmoCard | null): Draft => {
  if (!card) return emptyDraft();
  return {
    ...card,
    blocks: Object.fromEntries(BLOCKS.map((c) => [c, { score: card.blocks[c]?.score === null || card.blocks[c]?.score === undefined ? '' : String(card.blocks[c].score).replace('.', ','), status: card.blocks[c]?.status ?? '', note: card.blocks[c]?.note ?? '' }])),
    plan: card.plan.map((p) => ({ ...p })),
    clearanceUntil: card.clearanceUntil ?? '',
    limitUntil: card.limitUntil ?? '',
  };
};

/** Выбор одного из нескольких — кнопками; повторное нажатие выбранного снимает выбор. */
/* Выбранная кнопка — цветом состояния: серая подложка HeroUI почти не отличается от невыбранной. */
const PICKED: Record<Tone, string> = {
  ok: 'data-[selected=true]:bg-emerald-600 data-[selected=true]:text-white',
  watch: 'data-[selected=true]:bg-amber-500 data-[selected=true]:text-white',
  act: 'data-[selected=true]:bg-red-600 data-[selected=true]:text-white',
  none: '',
};

export function Choice({ value, options, onChange, label, testId }: { value: string; options: { id: string; label: string; tone: Tone }[]; onChange: (v: string) => void; label: string; testId: string }) {
  return (
    <ToggleButtonGroup
      size="sm"
      aria-label={label}
      selectionMode="single"
      selectedKeys={value ? [value] : []}
      onSelectionChange={(keys) => onChange(String([...keys][0] ?? ''))}
      className="flex-wrap"
      data-testid={testId}
    >
      {options.map((o) => (
        <ToggleButton key={o.id} id={o.id} className={PICKED[o.tone]} data-testid={testId + '-' + o.id}>
          {o.label}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}

export const statusOptions = (heart: boolean) => (heart ? ['cleared', 'checkup'] : ['ok', 'watch', 'act']).map((id) => ({ id, label: STATUS[id].label, tone: STATUS[id].tone }));
export const levelOptions = Object.entries(LEVEL).map(([id, l]) => ({ id, label: l.label, tone: l.tone }));

/** Предпросмотр карты из черновика: те же правила, что на сервере (`national/umoCard.ts` → `scoreCard`) — точки,
 *  кольцо и счётчики меняются при вводе. Сохраняет и считает начисто сервер. */
export function previewCard(d: Draft): UmoCard {
  const blocks: UmoCard['blocks'] = {};
  for (const c of BLOCKS) {
    const raw = d.blocks[c]?.score.trim().replace(',', '.') ?? '';
    const n = raw === '' ? NaN : Number(raw);
    blocks[c] = { score: c === 'heart' || !(n >= 0 && n <= 1) ? null : n, status: d.blocks[c]?.status ?? '', note: d.blocks[c]?.note ?? '' };
  }
  const scored = Object.keys(WEIGHTS).filter((c) => blocks[c].score !== null);
  const sumW = scored.reduce((a, c) => a + WEIGHTS[c], 0);
  const r1 = (x: number) => Math.round(x * 10) / 10;
  const total = sumW ? r1((100 * scored.reduce((a, c) => a + WEIGHTS[c] * blocks[c].score!, 0)) / sumW) : null;
  const losses = scored.map((c) => ({ code: c, points: r1((100 * WEIGHTS[c] * (1 - blocks[c].score!)) / sumW) })).sort((a, b) => b.points - a.points);
  const counts = { ok: 0, watch: 0, act: 0 };
  for (const c of Object.keys(WEIGHTS)) {
    const st = blocks[c].status as keyof typeof counts;
    if (st in counts) counts[st] += 1;
  }
  const fine = BLOCKS.filter((c) => c !== 'heart' && blocks[c].status === 'ok');
  return {
    ...d,
    blocks,
    clearanceUntil: d.clearanceUntil || null,
    limitUntil: d.limitUntil || null,
    total,
    losses,
    counts,
    fine,
  };
}
