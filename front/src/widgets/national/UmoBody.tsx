'use client';

/* «Общее состояние» осмотра — телом ✳ (06.12.2026, образец владельца продукта — Dribbble, Shakuro «Dashboard Design
   Concept», pinterest.com/pin/1000713979705129999). Посередине — фигура во весь рост с точками девяти блоков цвета
   состояния; слева — карточка выбранного блока, тонкая линия ведёт от неё к точке; стрелками карточки блоки
   листаются. Справа — показатель кольцом со счётчиками, плитки допуска и ограничения, «Изменить карту» врачу,
   «Коротко» с листанием и первые мероприятия плана. Фигура (своего пола) и миниатюры органов сгенерированы fal.ai
   в стиле образца ✳ (06.12.2026). Числа и состояния — с сервера, экран их только рисует. */

import { Button, Input, Modal, TextArea, TextField, useOverlayState } from '@heroui/react';
import { Check, ChevronLeft, ChevronRight, FileUp, Pencil, Plus, X } from 'lucide-react';
import { useLayoutEffect, useRef, useState, type Ref } from 'react';

import { dmy, parseUmoCardPdf, saveUmoCard, type Umo, type UmoCard, type UmoExam } from '@/entities/national';
import { PageCorner } from '@/widgets/app-shell';
import { placeholderFigure } from '@/shared/lib/figure';
import { DateInput } from '@/shared/ui/DateInput';
import { ModalSheet } from '@/shared/ui/ModalSheet';

import { BAR, BLOCKS, Choice, DOT, draftOf, LEVEL, levelOptions, previewCard, statusOptions, type Draft, num, Pill, Ring, STATUS, SUPPORT_LINES, toneOf, WEIGHTS, ZONES, type Tone } from './umoCardKit';

/* Точки блоков на фигуре — доли ширины и высоты рисунка, %: где в теле «живёт» блок. Фигуры (мужская и женская)
   сгенерированы fal.ai в одной позе ✳ 06.12.2026 (`public/national/umo/body-m|f.webp`; анатомическая модель мышц,
   как у образца), точки у них общие. */
const SPOT: Record<string, [number, number]> = {
  vision: [50, 6.5],
  immune: [50, 13.5],
  oxygen: [38, 22.5],
  heart: [60, 23.5],
  liver: [40, 30.5],
  nutrition: [59, 31],
  water: [50, 40.5],
  load: [38, 56],
  support: [62, 71],
};
/* Зоны опоры и движения на той же фигуре — видны, когда выбран блок «Опора и движение». */
const ZONE_SPOT: Record<string, [number, number]> = { neck: [50, 12], shoulder: [26, 18], back: [50, 44], knee: [62, 71] };
/* Кольцо точки — цветом состояния. Классы целиком. */
const RING_TONE: Record<Tone, string> = { ok: 'ring-emerald-500', watch: 'ring-amber-400', act: 'ring-red-500', none: 'ring-neutral-200' };
const FIGURE = { m: { src: '/national/umo/body-m.webp', ratio: 'aspect-[837/2400]' }, f: { src: '/national/umo/body-f.webp', ratio: 'aspect-[1026/2400]' } } as const;

/* Плитки справа — подложка цвета состояния, как плитки показателей у образца. Классы целиком. */
const TILE: Record<Tone, string> = {
  ok: 'bg-emerald-50 text-emerald-900',
  watch: 'bg-amber-50 text-amber-900',
  act: 'bg-red-50 text-red-900',
  none: 'bg-neutral-100 text-neutral-700',
};

/** Блок, с которого открывается карточка: первый с вмешательством, потом с вниманием, потом первый по порядку. */
function firstPick(card: UmoCard): string {
  for (const want of ['act', 'checkup', 'watch'])
    for (const code of BLOCKS) if (card.blocks[code]?.status === want) return code;
  return BLOCKS[0];
}

/** Фигура во весь рост (картинка fal.ai своего пола) и точки блоков поверх — круглые миниатюры органов (тоже fal.ai,
 *  `public/national/umo/icon-<блок>.webp`) с кольцом цвета состояния и номером, как у образца. */
function Figure({ card, titles, pick, onPick, boxRef, sex }: { card: UmoCard; titles: Record<string, string>; pick: string; onPick: (code: string) => void; boxRef: Ref<HTMLDivElement>; sex: string }) {
  const fig = FIGURE[sex === 'f' ? 'f' : 'm'];
  return (
    // Фигуру и точки не выделить мышью (двойной щелчок по точке иначе подсвечивает картинки) ✳ 06.12.2026.
    <div ref={boxRef} className={'relative mx-auto h-full max-w-full select-none [-webkit-tap-highlight-color:transparent] ' + fig.ratio} role="group" aria-label="Блоки состояния на фигуре">
      {/* eslint-disable-next-line @next/next/no-img-element -- статичная картинка из public */}
      <img src={fig.src} alt="" className="absolute inset-0 size-full object-contain select-none" draggable={false} data-testid="umo-body-figure" data-sex={sex === 'f' ? 'f' : 'm'} />
      {pick === 'support' &&
        ZONES.map((z) => {
          const level = card.support.zones[z.id]?.level;
          const [x, y] = ZONE_SPOT[z.id];
          return (
            <span
              key={z.id}
              aria-hidden
              className={'absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-white ' + DOT[level ? LEVEL[level].tone : 'none']}
              style={{ left: x + '%', top: y + '%' }}
            />
          );
        })}
      {BLOCKS.map((code, i) => {
        const [x, y] = SPOT[code];
        const st = card.blocks[code]?.status ?? '';
        const tone = toneOf(st);
        const on = code === pick;
        return (
          <button
            key={code}
            type="button"
            aria-label={i + 1 + '. ' + titles[code]}
            aria-pressed={on}
            onClick={() => onPick(code)}
            className={
              'absolute flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 shadow-[0_6px_18px_color-mix(in_srgb,var(--color-brand-900)_22%,transparent)] ring-2 backdrop-blur transition-[width,height] focus-visible:outline-2 focus-visible:outline-brand-500 ' +
              RING_TONE[tone] +
              (on ? ' z-10 size-14 ring-4' : ' size-10')
            }
            style={{ left: x + '%', top: y + '%' }}
            data-testid="umo-card-tile"
            data-code={code}
            data-status={st}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- статичная миниатюра из public */}
            <img src={'/national/umo/icon-' + code + '.webp'} alt="" className="size-[78%] object-contain" draggable={false} />
            <span className={'absolute -top-1.5 -right-1.5 flex size-[18px] items-center justify-center rounded-full text-[10px] font-semibold text-white ring-2 ring-white ' + DOT[tone]}>{i + 1}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Кто на осмотре — для карточки справа (снимок, имя, пол и возраст, регион, рост). */
export type ExamPerson = { id: string; name: string; sex: '' | 'm' | 'f'; age: number | null; region: string; avatar: string | null; heightCm: number | null; weightKg: number | null };

const yearsWord = (n: number) => (n % 10 === 1 && n % 100 !== 11 ? 'год' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? 'года' : 'лет');

/** Карточка человека ✳ (06.12.2026, образец владельца продукта — pinterest.com/pin/594404850857296582): своя обёртка,
 *  крупный снимок баннером слева, справа имя в две строки, пол и возраст, метки — рост и вес («164 см / 58 кг», как
 *  «5'11 / 160» у образца) и регион; внизу строкой — осмотр. Снимка нет — лицо заглушки своего пола. */
function PersonCard({ person }: { person: ExamPerson }) {
  const [surname, ...rest] = person.name.split(/\s+/);
  const face = person.avatar ?? placeholderFigure(person.id, person.sex);
  const who = [person.sex === 'f' ? 'Женщина' : person.sex === 'm' ? 'Мужчина' : '', person.age !== null ? person.age + ' ' + yearsWord(person.age) : ''].filter(Boolean).join(', ');
  const body = [person.heightCm ? person.heightCm + ' см' : '', person.weightKg ? num(person.weightKg, 0) + ' кг' : ''].filter(Boolean).join(' / ');
  return (
    <div className={CARD + ' flex flex-col overflow-hidden'} data-testid="umo-body-person">
      {/* Снимок — во всю высоту шапки карточки, вплотную к её краю, без своей рамки и поля (как у образца). */}
      <div className="grid grid-cols-[minmax(0,46%)_minmax(0,1fr)]">
        {/* Подложка снимка — та же, что у карточки ✳ (06.12.2026): снимок не выделен своим фоном. */}
        {/* Снимок тянется на всю высоту карточки — до её нижнего края. */}
        <div className="relative min-h-52 overflow-hidden">
          {/* eslint-disable-next-line @next/next/no-img-element -- снимок профиля или заглушка из public */}
          <img src={face} alt={person.name} className={'absolute inset-0 size-full ' + (person.avatar ? 'object-cover' : 'object-contain object-bottom')} />
        </div>
        <div className="flex min-w-0 flex-col justify-center gap-1 py-5 pr-4 pl-1">
          <span className="text-[20px] leading-tight font-semibold [overflow-wrap:anywhere]">
            <span className="block">{surname}</span>
            <span className="block">{rest.join(' ')}</span>
          </span>
          {who && <span className="text-[13px] text-neutral-500">{who}</span>}
          <div className="mt-2 flex flex-wrap gap-1.5 text-[12px]">
            {body && (
              <span className="rounded-full bg-neutral-100 px-2.5 py-1 font-medium tabular-nums" data-testid="umo-body-measure">
                {body}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Линейка роста: от пола (низ фигуры) до макушки (верх — рост спортсмена), деления через 10 см, подписи через 20. */
function Ruler({ height }: { height: number }) {
  const ticks = Array.from({ length: Math.floor(height / 10) + 1 }, (_, i) => i * 10);
  return (
    <div className="relative mr-4 h-full w-12 shrink-0 max-md:hidden" aria-label={'Рост ' + height + ' см'} data-testid="umo-body-ruler">
      <span className="absolute top-0 right-0 bottom-0 w-px bg-neutral-300" />
      {ticks.map((v) => (
        // Строка нулевой высоты на отметке: подпись и деление центрируются по одной линии.
        <span key={v} className="absolute right-0 flex h-0 items-center gap-1.5" style={{ top: (1 - v / height) * 100 + '%' }}>
          {v % 20 === 0 && <span className="text-[10px] leading-none text-neutral-400 tabular-nums">{v}</span>}
          <span className={'h-px bg-neutral-300 ' + (v % 20 === 0 ? 'w-3' : 'w-1.5')} />
        </span>
      ))}
      <span className="absolute top-0 right-0 flex -translate-y-1/2 translate-x-1/2 items-center">
        <span className="rounded-full bg-brand-600 px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap text-white tabular-nums">{height} см</span>
      </span>
    </div>
  );
}

/* Обёртка карточек справа и слева — белая, скруглённая, с мягкой тенью. */
/* «Жидкое стекло» ✳ (06.12.2026, просьба владельца продукта): полупрозрачная белая подложка с размытием и насыщением
   того, что за ней, светлая кромка и блик сверху, мягкая тень. */
const CARD =
  'rounded-2xl border border-white/70 bg-white/55 shadow-[0_12px_40px_color-mix(in_srgb,var(--color-brand-900)_10%,transparent),inset_0_1px_0_color-mix(in_srgb,white_90%,transparent)] backdrop-blur-xl backdrop-saturate-150';

/** Окно «Опора и движение»: зоны (выраженность и заметка) и анамнез, жалобы, осанка. Правки идут в черновик карты —
 *  сохраняет общая кнопка «Сохранить». */
function SupportDialog({ draft, set }: { draft: Draft; set: (f: (d: Draft) => Draft) => void }) {
  const state = useOverlayState();
  const zone = (id: string, patch: Partial<{ level: string; note: string }>) =>
    set((x) => ({ ...x, support: { ...x.support, zones: { ...x.support.zones, [id]: { ...x.support.zones[id], ...patch } } } }));
  return (
    <Modal state={state}>
      <Button variant="tertiary" size="sm" className="self-start rounded-xl" data-testid="umo-support-open">
        <Pencil size={14} /> Зоны и анамнез
      </Button>
      {/* Шире обычного окна: выраженность — в одну строку, заметка рядом ✳ (06.12.2026). */}
      <ModalSheet size="lg" className="rounded-xl sm:max-w-[min(64rem,calc(100vw-2rem))]" testId="umo-support-dialog">
        <Modal.CloseTrigger />
        <Modal.Header>
          <Modal.Heading className="text-lg font-semibold">Опора и движение</Modal.Heading>
        </Modal.Header>
        <Modal.Body className="flex flex-col divide-y divide-neutral-100 overflow-x-hidden">
          {ZONES.map((z) => (
            <div key={z.id} className="grid items-center gap-3 py-3 md:grid-cols-[11rem_auto_minmax(12rem,1fr)] [&_[role=group]]:flex-nowrap" data-testid="umo-card-zone-row" data-zone={z.id}>
              <span className="text-[13px] font-semibold">{z.label}</span>
              <Choice value={draft.support.zones[z.id].level} options={levelOptions} onChange={(v) => zone(z.id, { level: v })} label={z.label} testId="umo-card-zone-level" />
              <TextField value={draft.support.zones[z.id].note} onChange={(v) => zone(z.id, { note: v })} aria-label={'Заметка: ' + z.label}>
                <Input placeholder="Заметка" className="rounded-xl" data-testid="umo-card-zone-note" />
              </TextField>
            </div>
          ))}
          {SUPPORT_LINES.map((l) => (
            <div key={l.id} className="grid items-center gap-3 py-3 md:grid-cols-[11rem_auto_minmax(12rem,1fr)] [&_[role=group]]:flex-nowrap">
              <span className="text-[13px] font-semibold">{l.label}</span>
              <Choice value={draft.support[l.id]} options={levelOptions} onChange={(v) => set((x) => ({ ...x, support: { ...x.support, [l.id]: v } }))} label={l.label} testId={'umo-card-' + l.id} />
            </div>
          ))}
        </Modal.Body>
        <Modal.Footer>
          <Button variant="primary" className="ml-auto rounded-xl" onPress={state.close} data-testid="umo-support-done">
            Готово
          </Button>
        </Modal.Footer>
      </ModalSheet>
    </Modal>
  );
}

/** Вкладки правой колонки. */
export type SideTab = 'score' | 'clearance' | 'summary' | 'plan';
/** Вкладки правой колонки — в шапке страницы осмотра (`?s=`) ✳ 06.12.2026. */
export const SIDE_TABS: { id: SideTab; label: string }[] = [
  { id: 'score', label: 'Показатель' },
  { id: 'clearance', label: 'Допуск' },
  { id: 'summary', label: 'Заключение' },
  { id: 'plan', label: 'План' },
];


/** Состояние блока — тремя (у сердца — двумя) равными долями; выбранная залита цветом состояния. */
function StatusPicker({ value, heart, onChange, label }: { value: string; heart: boolean; onChange: (v: string) => void; label: string }) {
  const options = statusOptions(heart);
  const fill: Record<Tone, string> = { ok: 'bg-emerald-600 text-white', watch: 'bg-amber-500 text-white', act: 'bg-red-600 text-white', none: '' };
  return (
    <div role="radiogroup" aria-label={label} className={'grid gap-1 rounded-xl bg-neutral-100/80 p-1 ' + (options.length === 3 ? 'grid-cols-3' : 'grid-cols-2')} data-testid="umo-card-status">
      {options.map((o) => {
        const on = value === o.id;
        return (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(on ? '' : o.id)}
            className={'flex min-w-0 items-center justify-center gap-1.5 rounded-lg px-1.5 py-2 text-[12px] font-medium transition-colors ' + (on ? fill[o.tone] + ' shadow-sm' : 'text-neutral-600 hover:bg-white')}
            data-testid={'umo-card-status-' + o.id}
          >
            <span className="leading-tight hyphens-auto" lang="ru">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Правка «на теле»: черновик и его изменение, «Сохранить» / «Отменить». Есть — поля вместо значений. */
type BodyEdit = { draft: Draft; set: (f: (d: Draft) => Draft) => void; save: () => void; dirty: boolean; busy: boolean; error: string | null };

export function UmoBody({ card, titles, sex = '', person, edit, side = 'score' }: { card: UmoCard; titles: Record<string, string>; sex?: string; person?: ExamPerson; edit?: BodyEdit; side?: SideTab }) {
  const [pick, setPick] = useState(() => firstPick(card));
  const [tip, setTip] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const detail = useRef<HTMLDivElement>(null);
  const figure = useRef<HTMLDivElement>(null);
  const [line, setLine] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);

  // Линия от карточки к точке: считается по живой раскладке (фигура масштабируется под блок).
  useLayoutEffect(() => {
    const measure = () => {
      const b = box.current?.getBoundingClientRect();
      const d = detail.current?.getBoundingClientRect();
      const s = figure.current?.getBoundingClientRect();
      if (!b || !d || !s || window.innerWidth < 1024) return setLine(null);
      const [x, y] = SPOT[pick];
      // Линия кончается у края выбранного круга (радиус 28 + кольцо 4), а не в его центре; подходит слева горизонтально.
      setLine({ x1: d.right - b.left, y1: d.top + 48 - b.top, x2: s.left + (x / 100) * s.width - b.left - 32, y2: s.top + (y / 100) * s.height - b.top });
    };
    measure();
    // Слева над карточкой блока — карточка спортсмена: она приходит позже и сдвигает карточку блока вниз.
    const ro = new ResizeObserver(measure);
    for (const el of [box.current, detail.current, figure.current]) if (el) ro.observe(el);
    return () => ro.disconnect();
  }, [pick, person]);

  const e = card.blocks[pick];
  const tone = toneOf(e?.status ?? '');
  const loss = card.losses.find((l) => l.code === pick);
  const at = BLOCKS.indexOf(pick as (typeof BLOCKS)[number]);
  const step = (d: number) => setPick(BLOCKS[(at + d + BLOCKS.length) % BLOCKS.length]);
  const tips = [
    { label: 'Главное', text: card.main, id: 'main' },
    { label: 'Под наблюдением', text: card.watch, id: 'watch' },
    { label: 'Что делаем', text: card.actions, id: 'actions' },
  ];
  const t = tips[tip];
  const limitTone: Tone = card.loadLimit ? 'watch' : 'ok';
  const d = edit?.draft;
  const setBlock = (patch: Partial<Draft['blocks'][string]>) => edit?.set((x) => ({ ...x, blocks: { ...x.blocks, [pick]: { ...x.blocks[pick], ...patch } } }));
  const setPlan = (i: number, patch: Partial<Draft['plan'][number]>) => edit?.set((x) => ({ ...x, plan: x.plan.map((p, j) => (j === i ? { ...p, ...patch } : p)) }));

  return (
    <div
      ref={box}
      className="relative grid gap-4 lg:grid-cols-[minmax(0,19rem)_minmax(0,1fr)_minmax(0,20rem)]"
      data-testid="umo-body"
    >
      {line && (
        <svg className="pointer-events-none absolute inset-0 z-20 size-full max-lg:hidden" aria-hidden>
          <path d={`M${line.x1} ${line.y1} C ${(line.x1 + line.x2) / 2} ${line.y1}, ${(line.x1 + line.x2) / 2} ${line.y2}, ${line.x2} ${line.y2}`} fill="none" className="stroke-brand-500" strokeWidth="1.5" />
          <circle cx={line.x1} cy={line.y1} r="3.5" className="fill-brand-500" />
        </svg>
      )}

      {/* Слева: карточка спортсмена (как у образца — вверху слева ✳ 06.12.2026), под ней — карточка выбранного блока. */}
      <div className="relative z-10 flex flex-col gap-4 self-start">
      {person && <PersonCard person={person} />}
      <div ref={detail} className={CARD + ' relative z-10 flex flex-col gap-3 p-5'} data-testid="umo-body-detail" data-code={pick}>
        {/* Шапка карточки: название блока, справа — листание одной сдвоенной кнопкой; подсветка при наведении
            заливает всю половину, а не кружок ✳ (06.12.2026). */}
        <div className="flex items-center gap-3">
          <h3 className="m-0 min-w-0 flex-1 text-[20px] leading-tight font-semibold" data-testid="umo-body-title">
            {titles[pick]}
          </h3>
          <div className="flex h-9 shrink-0 items-stretch overflow-hidden rounded-full border border-neutral-200 bg-white/80" role="group" aria-label="Листать блоки">
            <Button isIconOnly size="sm" variant="ghost" aria-label="Предыдущий блок" onPress={() => step(-1)} className="h-full w-10 min-w-10 rounded-none hover:bg-neutral-100">
              <ChevronLeft size={16} />
            </Button>
            <span className="my-2 w-px bg-neutral-200" aria-hidden />
            <Button isIconOnly size="sm" variant="ghost" aria-label="Следующий блок" onPress={() => step(1)} className="h-full w-10 min-w-10 rounded-none hover:bg-neutral-100">
              <ChevronRight size={16} />
            </Button>
          </div>
        </div>
        {d ? (
          // Правка блока по образцам (pinterest.com/pin/574983077440039270 — подписи разделов, шкала балла ползунком;
          // pin/435582595235521486 — выбор состояния равными долями) ✳ 06.12.2026.
          <div className="flex flex-col gap-3" data-testid="umo-card-row" data-code={pick}>
            <div className="flex flex-col gap-1.5">
              <StatusPicker value={d.blocks[pick].status} heart={pick === 'heart'} onChange={(v) => setBlock({ status: v })} label={'Состояние: ' + titles[pick]} />
            </div>
            {pick !== 'heart' && (
              <div className="flex flex-col gap-1.5">
                <span className="flex items-center justify-between text-[11px] font-semibold tracking-wide text-neutral-400 uppercase">
                  Балл
                  <TextField value={d.blocks[pick].score} onChange={(v) => setBlock({ score: v })} aria-label={'Балл: ' + titles[pick]} className="w-16">
                    <Input inputMode="decimal" placeholder="0…1" className="h-7 rounded-lg px-2 text-right text-[13px] font-semibold normal-case tabular-nums" data-testid="umo-card-score" />
                  </TextField>
                </span>
                {/* Шкала балла: одна полоса-градиент (красный → жёлтый → зелёный) и круглый бегунок поверх ✳ 06.12.2026. */}
                <div className="relative h-5">
                  <span className="absolute inset-x-0 top-1/2 h-2 -translate-y-1/2 rounded-full bg-[linear-gradient(90deg,var(--color-red-500),var(--color-amber-400)_50%,var(--color-emerald-500))]" aria-hidden />
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={Number(d.blocks[pick].score.replace(',', '.')) || 0}
                    onChange={(ev) => setBlock({ score: String(Math.round(Number(ev.target.value) * 100) / 100).replace('.', ',') })}
                    aria-label={'Балл ползунком: ' + titles[pick]}
                    className="absolute inset-0 w-full cursor-pointer appearance-none bg-transparent [&::-moz-range-thumb]:size-5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-white [&::-moz-range-thumb]:bg-brand-600 [&::-moz-range-thumb]:shadow [&::-moz-range-track]:bg-transparent [&::-webkit-slider-runnable-track]:bg-transparent [&::-webkit-slider-thumb]:size-5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-white [&::-webkit-slider-thumb]:bg-brand-600 [&::-webkit-slider-thumb]:shadow-[0_2px_6px_color-mix(in_srgb,var(--color-brand-900)_35%,transparent)]"
                  />
                </div>
              </div>
            )}
            <div className="flex flex-col gap-1.5">
              <TextField value={d.blocks[pick].note} onChange={(v) => setBlock({ note: v })} aria-label={'Заметка: ' + titles[pick]}>
                <Input placeholder="+ Добавить заметку" className="rounded-xl bg-white/70" data-testid="umo-card-note" />
              </TextField>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            {e?.status ? <Pill tone={tone}>{STATUS[e.status].label}</Pill> : <span className="text-[13px] text-neutral-400">Состояние не указано</span>}
            {e?.note && <span className="text-[14px] font-medium">{e.note}</span>}
          </div>
        )}
        {pick !== 'heart' && (
          <div className="flex flex-col gap-1.5 rounded-xl bg-neutral-50 p-3">
            {/* В правке балл уже в поле выше — числом не повторяем. */}
            {!d && (
              <div className="flex items-baseline justify-between text-[13px]">
                <span className="text-neutral-500">Балл блока</span>
                <b className="text-[18px] font-semibold tabular-nums">{e?.score == null ? '—' : num(e.score, 2)}</b>
              </div>
            )}
            {/* В правке полосу даёт ползунок выше — не повторяем. */}
            {!d && (
              <span className="h-2 rounded-full bg-neutral-200">
                {e?.score != null && <span className={'block h-2 rounded-full ' + BAR[tone]} style={{ width: e.score * 100 + '%' }} />}
              </span>
            )}
            <div className="flex justify-between text-[12px] text-neutral-500">
              <span>вес {WEIGHTS[pick]?.toLocaleString('ru-RU')}</span>
              <span>{loss && loss.points > 0 ? '−' + num(loss.points) + ' из 100' : 'потерь нет'}</span>
            </div>
          </div>
        )}
        {pick === 'heart' && <p className="m-0 rounded-xl bg-neutral-50 p-3 text-[13px] text-neutral-600">Допуск, в общий показатель не входит</p>}
        {pick === 'support' && d && (
          // Длинный список зон и анамнеза — в окне ✳ (06.12.2026, просьба владельца продукта); в карточке — сводка.
          <div className="flex flex-col gap-2 border-t border-neutral-100 pt-3">
            <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-[13px]">
              {[...ZONES.map((z) => ({ id: z.id, label: z.label, level: d.support.zones[z.id].level, note: d.support.zones[z.id].note })), ...SUPPORT_LINES.map((l) => ({ id: l.id, label: l.label, level: d.support[l.id], note: '' }))].map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-2">
                  <span className="flex min-w-0 items-center gap-2">
                    <span className={'size-2 shrink-0 rounded-full ' + DOT[r.level ? LEVEL[r.level].tone : 'none']} />
                    <span className="truncate">{r.label}</span>
                  </span>
                  <span className="shrink-0 text-[12px] text-neutral-500">{r.level ? LEVEL[r.level].label : '—'}</span>
                </li>
              ))}
            </ul>
            <SupportDialog draft={d} set={(f) => edit?.set(f)} />
          </div>
        )}
        {pick === 'support' && !d && (
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {ZONES.map((z) => {
              const zone = card.support.zones[z.id];
              return (
                <li key={z.id} className="text-[13px]" data-testid="umo-card-zone" data-zone={z.id} data-level={zone?.level ?? ''}>
                  <span className="flex items-center gap-2 font-medium">
                    <span className={'size-2 rounded-full ' + DOT[zone?.level ? LEVEL[zone.level].tone : 'none']} />
                    {z.label}
                    {zone?.level && <span className="font-normal text-neutral-500">· {LEVEL[zone.level].label}</span>}
                  </span>
                  {zone?.note && <span className="block pl-4 text-[12px] text-neutral-500">{zone.note}</span>}
                </li>
              );
            })}
            {SUPPORT_LINES.map((l) =>
              card.support[l.id] ? (
                <li key={l.id} className="text-[12px] text-neutral-600">
                  {l.label}: {LEVEL[card.support[l.id]].label}
                </li>
              ) : null,
            )}
          </ul>
        )}
      </div>
      </div>

      {/* Фигура и линейка роста слева от неё ✳ (06.12.2026, образец — шкала у фигуры). */}
      <div className="relative flex h-[560px] items-start justify-center lg:h-[820px]">
        <div className="relative flex h-full items-start">
          {person?.heightCm ? <Ruler height={person.heightCm} /> : null}
          <Figure card={card} titles={titles} pick={pick} onPick={setPick} boxRef={figure} sex={sex} />
        </div>
      </div>

      {/* Справа — по вкладке из шапки страницы ✳ (06.12.2026, просьба владельца продукта): меняется только эта колонка,
          карточки слева, фигура и черновик врача остаются на месте. */}
      <div className="relative z-10 flex flex-col gap-3 self-start">
        {side === 'score' && (
          <>
        <div className={CARD + ' flex items-center gap-4 p-5'}>
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <span className="text-[15px] font-semibold">Общий показатель</span>
            <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-[13px]" data-testid="umo-card-counts">
              <li className="flex items-center gap-2"><span className={'size-2 rounded-full ' + DOT.ok} />{card.counts.ok} в норме</li>
              <li className="flex items-center gap-2"><span className={'size-2 rounded-full ' + DOT.watch} />{card.counts.watch} внимание</li>
              <li className="flex items-center gap-2"><span className={'size-2 rounded-full ' + DOT.act} />{card.counts.act} вмешательство</li>
            </ul>
          </div>
          <Ring value={card.total} />
        </div>

        {/* Где теряются баллы — бывшая вкладка «Потери», карточкой рядом с показателем ✳ (06.12.2026). */}
        {card.losses.some((l) => l.points > 0) && (
          <div className={CARD + ' flex flex-col gap-2 p-5'} data-testid="umo-card-losses">
            <span className="text-[15px] font-semibold">Где теряются баллы</span>
            <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
              {card.losses
                .filter((l) => l.points > 0)
                .map((l) => (
                  <li key={l.code} className="grid grid-cols-[minmax(0,1fr)_5rem_3rem] items-center gap-2 text-[13px]" data-testid="umo-card-loss" data-code={l.code}>
                    <button type="button" onClick={() => setPick(l.code)} className="truncate text-left hover:text-brand-600">
                      {titles[l.code]}
                    </button>
                    <span className="h-1.5 rounded-full bg-neutral-100">
                      <span className={'block h-1.5 rounded-full ' + BAR[toneOf(card.blocks[l.code]?.status ?? '')]} style={{ width: Math.min(100, (l.points / Math.max(...card.losses.map((x) => x.points))) * 100) + '%' }} />
                    </span>
                    <span className="text-right font-semibold tabular-nums">−{num(l.points)}</span>
                  </li>
                ))}
            </ul>
          </div>
        )}
          </>
        )}
        {side === 'clearance' && (
          // Без общей карточки-обёртки: плитки допуска и ограничения — сами карточки ✳ (06.12.2026).
          <div className="flex flex-col gap-3" data-testid="umo-body-clearance">
            {/* «Сердце» плиткой не повторяем — оно точкой 7 на фигуре ✳ (06.12.2026). */}
            <div className={'flex flex-col gap-1 rounded-2xl p-4 shadow-[0_8px_30px_color-mix(in_srgb,var(--color-brand-900)_8%,transparent)] ' + TILE[card.clearanceUntil ? 'ok' : 'none']} data-testid="umo-card-clearance-view">
              <span className="text-[11px] opacity-70">Допуск до</span>
              {d ? (
                <div>
                  <DateInput hideLabel label="Допуск до" value={d.clearanceUntil || null} onChange={(v) => edit?.set((x) => ({ ...x, clearanceUntil: v ?? '' }))} testId="umo-card-clearance" />
                </div>
              ) : (
                <b className="text-[15px] font-semibold tabular-nums">{card.clearanceUntil ? dmy(card.clearanceUntil) : '—'}</b>
              )}
            </div>
            <div className={'flex flex-col gap-1 rounded-2xl p-4 shadow-[0_8px_30px_color-mix(in_srgb,var(--color-brand-900)_8%,transparent)] ' + TILE[limitTone]} data-testid="umo-card-limit-view">
              <span className="text-[11px] opacity-70">Ограничение нагрузки{!d && card.loadLimit && card.limitUntil ? ' · до ' + dmy(card.limitUntil) : ''}</span>
              {d ? (
                <div className="flex flex-col gap-1.5">
                  <input
                    value={d.loadLimit}
                    onChange={(ev) => edit?.set((x) => ({ ...x, loadLimit: ev.target.value }))}
                    placeholder="Нет"
                    aria-label="Ограничение нагрузки"
                    className="w-full bg-transparent text-[15px] font-semibold outline-none placeholder:text-current placeholder:opacity-50"
                    data-testid="umo-card-limit"
                  />
                  <div>
                    <DateInput hideLabel label="Ограничение до" value={d.limitUntil || null} onChange={(v) => edit?.set((x) => ({ ...x, limitUntil: v ?? '' }))} testId="umo-card-limit-until" />
                  </div>
                </div>
              ) : (
                <b className="text-[15px] font-semibold">{card.loadLimit || 'Нет'}</b>
              )}
            </div>
          </div>
        )}
        {side === 'summary' && (
          <div className={CARD + ' flex flex-col gap-2 p-5'} data-testid="umo-body-tips">
          <div className="flex items-center justify-between">
            <span className="text-[15px] font-semibold">{t.label}</span>
            <span className="flex items-center gap-1 text-[12px] text-neutral-500 tabular-nums">
              <Button isIconOnly size="sm" variant="ghost" aria-label="Назад" onPress={() => setTip((tip + 2) % 3)} className="size-7 min-w-7">
                <ChevronLeft size={15} />
              </Button>
              {tip + 1}/3
              <Button isIconOnly size="sm" variant="ghost" aria-label="Дальше" onPress={() => setTip((tip + 1) % 3)} className="size-7 min-w-7">
                <ChevronRight size={15} />
              </Button>
            </span>
          </div>
          {d ? (
            <TextField key={t.id} value={d[t.id as 'main' | 'watch' | 'actions']} onChange={(v) => edit?.set((x) => ({ ...x, [t.id]: v }))} aria-label={t.label}>
              <TextArea rows={5} className="rounded-xl bg-brand-50" data-testid={'umo-card-' + t.id + '-input'} />
            </TextField>
          ) : (
            <p className="m-0 line-clamp-6 rounded-xl bg-brand-50 p-3 text-[13px] whitespace-pre-line text-neutral-700" data-testid={'umo-card-' + t.id}>
              {t.text || '—'}
            </p>
          )}
          </div>
        )}
        {side === 'plan' && (
          <div className={CARD + ' flex flex-col gap-2 p-5'} data-testid="umo-body-plan">
          {d && (
            <div className="flex flex-col gap-2">
              <span className="text-[15px] font-semibold">План мероприятий</span>
              {/* План — списком дел: круглая отметка «выполнено», мероприятие и срок в строку, убрать — по наведению. */}
              {d.plan.map((p, i) => (
                <div key={i} className="group flex items-start gap-2 border-b border-neutral-100 pb-2 last:border-b-0" data-testid="umo-card-plan-input">
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={p.done}
                    aria-label="Выполнено"
                    onClick={() => setPlan(i, { done: !p.done })}
                    className={'mt-1.5 flex size-5 shrink-0 items-center justify-center rounded-full border-2 ' + (p.done ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-neutral-300 hover:border-emerald-500')}
                    data-testid="umo-card-plan-done"
                  >
                    {p.done && <Check size={12} strokeWidth={3} />}
                  </button>
                  <div className="flex min-w-0 flex-1 flex-col">
                    <input
                      value={p.what}
                      onChange={(ev) => setPlan(i, { what: ev.target.value })}
                      placeholder="Мероприятие"
                      aria-label="Мероприятие"
                      className={'w-full bg-transparent py-1 text-[13px] font-medium outline-none placeholder:text-neutral-400 ' + (p.done ? 'text-neutral-400 line-through' : '')}
                      data-testid="umo-card-plan-what"
                    />
                    <input
                      value={p.when}
                      onChange={(ev) => setPlan(i, { when: ev.target.value })}
                      placeholder="Срок"
                      aria-label="Срок"
                      className="w-full bg-transparent text-[12px] text-neutral-500 outline-none placeholder:text-neutral-300"
                      data-testid="umo-card-plan-when"
                    />
                  </div>
                  <button
                    type="button"
                    aria-label="Убрать мероприятие"
                    onClick={() => edit?.set((x) => ({ ...x, plan: x.plan.filter((_, j) => j !== i) }))}
                    className="mt-1 rounded-md p-1 text-neutral-400 opacity-0 group-hover:opacity-100 hover:bg-neutral-100 hover:text-red-600 focus-visible:opacity-100"
                  >
                    <X size={14} />
                  </button>
                </div>
              ))}
              <Button variant="tertiary" size="sm" className="self-start rounded-xl" onPress={() => edit?.set((x) => ({ ...x, plan: [...x.plan, { what: '', when: '', done: false }] }))} data-testid="umo-card-plan-add">
                <Plus size={14} /> Мероприятие
              </Button>
            </div>
          )}
          {!d && card.plan.length > 0 && (
            <div className="flex flex-col gap-2">
              <span className="text-[15px] font-semibold">План мероприятий</span>
              <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-[13px]">
                {card.plan.map((p, i) => (
                  <li key={i} className="flex items-start gap-2" data-testid="umo-card-plan-row">
                    <span className={'mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border ' + (p.done ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-neutral-300')}>
                      {p.done && <Check size={11} />}
                    </span>
                    <span className="flex min-w-0 flex-col">
                      <span className={p.done ? 'text-neutral-400 line-through' : ''}>{p.what}</span>
                      {p.when && <span className="text-[12px] text-neutral-500">{p.when}</span>}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
            {!d && !card.plan.length && <p className="m-0 text-[13px] text-neutral-500">Мероприятий нет</p>}
          </div>
        )}
      </div>
      {edit && (
        // Только кнопка, плавающая у низа области; полосы-подложки нет ✳ (06.12.2026, просьба владельца продукта).
        <div className="pointer-events-none sticky bottom-4 z-30 col-span-full flex items-center justify-end gap-3">
          {edit.error && <span className="pointer-events-auto rounded-xl bg-white/80 px-3 py-2 text-[13px] text-red-600 shadow-sm backdrop-blur" data-testid="umo-card-error">{edit.error}</span>}
          <Button variant="primary" className="pointer-events-auto rounded-xl px-6 shadow-[0_10px_30px_color-mix(in_srgb,var(--color-brand-900)_30%,transparent)]" isDisabled={edit.busy || !edit.dirty} onPress={edit.save} data-testid="umo-card-save">
            Сохранить
          </Button>
        </div>
      )}
    </div>
  );
}

/** Правка карты врачом — тот же вид «на теле», только с полями ✳ (06.12.2026, просьба владельца продукта). Черновик —
 *  здесь; точки, кольцо и счётчики пересчитываются при вводе (`previewCard`), сохраняет и считает начисто сервер. */
export function UmoBodyEditor({
  exam,
  titles,
  sex,
  person,
  onSaved,
  side,
}: {
  side?: SideTab;
  exam: UmoExam;
  titles: Record<string, string>;
  sex?: string;
  person?: ExamPerson;
  onSaved: (u: Umo) => void;
}) {
  const [draft, setDraft] = useState<Draft>(() => draftOf(exam.card));
  // Сохранённое — с чем сравнивать черновик: «Сохранить» активна, только когда есть изменения.
  const [base, setBase] = useState(() => JSON.stringify(draftOf(exam.card)));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dirty = JSON.stringify(draft) !== base;
  async function save() {
    setBusy(true);
    setError(null);
    try {
      const u = await saveUmoCard(exam.id, draft);
      setBase(JSON.stringify(draft));
      onSaved(u);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  // Загрузка PDF-карты врача: сервер разбирает файл, ответ ложится в черновик (заметки блоков и допуск остаются).
  const fileInput = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(false);
  async function upload(file: File) {
    setReading(true);
    setError(null);
    try {
      const { card } = await parseUmoCardPdf(exam.id, file);
      setDraft((x) => ({
        ...x,
        blocks: Object.fromEntries(Object.entries(x.blocks).map(([code, b]) => [code, { ...b, score: card.blocks[code]?.score ?? b.score, status: card.blocks[code]?.status || b.status }])),
        support: card.support,
        main: card.main || x.main,
        watch: card.watch || x.watch,
        actions: card.actions || x.actions,
        plan: card.plan.length ? card.plan : x.plan,
      }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setReading(false);
      if (fileInput.current) fileInput.current.value = '';
    }
  }
  return (
    <div data-testid="umo-card-form">
      <PageCorner>
        <input ref={fileInput} type="file" accept="application/pdf,.pdf" className="hidden" onChange={(ev) => ev.target.files?.[0] && void upload(ev.target.files[0])} data-testid="umo-card-pdf-input" />
        <Button variant="tertiary" size="sm" className="rounded-xl bg-white/70 backdrop-blur" isDisabled={reading} onPress={() => fileInput.current?.click()} data-testid="umo-card-pdf">
          <FileUp size={15} /> {reading ? 'Читаю PDF…' : 'Загрузить PDF'}
        </Button>
      </PageCorner>
      <UmoBody
        card={previewCard(draft)}
        titles={titles}
        sex={sex}
        person={person}
        side={side}
        edit={{ draft, set: (f) => setDraft(f), save: () => void save(), dirty, busy, error }}
      />
    </div>
  );
}
