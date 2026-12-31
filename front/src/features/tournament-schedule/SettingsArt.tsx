'use client';

/* Сетка рядом с настройками системы ✳ (30.12.2026, просьба владельца продукта: «справа сетка, при наведении — та часть, о которой
   настройка»). `part` — настройка под указателем (`data-part` строки или отметки, `bracketRows`): её часть закрашена. Отмеченное для
   жребия закрашено слабее, выключенное — пунктиром. Размер листа — самый большой у системы (32 и 48), у групп и подгрупп — по
   настройкам: картинка показывает, что где находится, а не состав турнира. Рисунок раскладывается по
   размеру своей карточки и занимает её целиком ✳ (31.12.2026). */

import { useEffect, useRef, useState, type ReactNode } from 'react';

import type { BracketSettings } from '@/entities/tournament';
import { canonicalSlots } from '@/server/tournaments/bracketDraw';

type Tone = 'hot' | 'soft' | 'off' | 'fixed' | 'base';
const FILL: Record<Tone, string> = {
  hot: 'fill-qtt-teal', soft: 'fill-qtt-teal/35', off: 'fill-white stroke-neutral-300 [stroke-dasharray:2_2]', fixed: 'fill-sky-950', base: 'fill-neutral-300',
};
type Paint = (part: string, on?: boolean) => Tone;

const Bar = ({ x, y, w = 26, h = 6, tone }: { x: number; y: number; w?: number; h?: number; tone: Tone }) => <rect x={x} y={y} width={w} height={h} rx={2} className={FILL[tone]} />;
const Title = ({ x, y, hot = false, children }: { x: number; y: number; hot?: boolean; children: ReactNode }) => (
  <text x={x} y={y} className={'text-[12px] font-semibold ' + (hot ? 'fill-qtt-teal' : 'fill-neutral-500')}>{children}</text>
);

const range = (n: number) => Array.from({ length: n }, (_, i) => i);

type Box = { x: number; y: number; w: number; h: number };
const barOf = (w: number) => Math.min(w * 0.22, 72);

/** Дерево на всю отведённую рамку: позиции сверху вниз (`null` — соперника нет), справа — встреча, к которой они сходятся. */
function Tree({ x, y, w, h, slots, tone, line = 'base', end }: Box & { slots: (number | null)[]; tone: (slot: number) => Tone; line?: Tone; end?: Tone }) {
  const pairs = range(slots.length / 2).map((i) => [slots[2 * i], slots[2 * i + 1]].filter((v) => v !== null));
  // Встреча — две плашки, ждущий второго круга — одна; между встречами просвет.
  const unit = h / (pairs.reduce((n, p) => n + (p.length > 1 ? 3.1 : 1.9), 0) - 0.9);
  const high = Math.min(unit, 14);
  const bar = barOf(w);
  const dx = (w - 2 * bar) / Math.log2(pairs.length);
  const bars: ReactNode[] = [];
  let at = y;
  let ys: number[] = [];
  for (const p of pairs) {
    p.forEach((v, n) => bars.push(<Bar key={v} x={x} y={at + n * unit * 1.2} w={bar} h={high} tone={tone(v)} />));
    ys.push(at + ((p.length - 1) * unit * 1.2 + high) / 2);
    at += unit * (p.length > 1 ? 3.1 : 1.9);
  }
  let from = x + bar;
  const d: string[] = [];
  while (ys.length > 1) {
    const next: number[] = [];
    for (let i = 0; i < ys.length; i += 2) {
      const mid = (ys[i] + ys[i + 1]) / 2;
      d.push(`M${from} ${ys[i]}h${dx / 2}V${ys[i + 1]}h${-dx / 2}M${from + dx / 2} ${mid}h${dx / 2}`);
      next.push(mid);
    }
    ys = next;
    from += dx;
  }
  return (
    <g>
      <path d={d.join('')} className={'fill-none ' + (line === 'hot' ? 'stroke-qtt-teal' : 'stroke-neutral-300')} strokeWidth={1.2} strokeDasharray={line === 'off' ? '2 2' : undefined} />
      {bars}
      <Bar x={from} y={ys[0] - 6} w={bar} h={12} tone={end ?? 'base'} />
    </g>
  );
}

/** Полосы мест: проигравшие каждого круга играют между собой. */
function Bands({ x, y, w, h, list, cols, tone }: Box & { list: string[]; cols: number; tone: Tone }) {
  const [cw, ch] = [w / cols, h / Math.ceil(list.length / cols)];
  return list.map((label, i) => {
    const [bx, by] = [x + (i % cols) * cw, y + Math.floor(i / cols) * ch];
    return (
      <g key={label}>
        <Title x={bx} y={by + 10} hot={tone === 'hot'}>{label}</Title>
        <Tree x={bx} y={by + 18} w={cw - (cols > 1 ? 22 : 0)} h={ch - 40} slots={range(4)} tone={() => tone} line={tone} end={tone} />
      </g>
    );
  });
}

/** Кто на позиции: номер по силе сверху вниз. */
const powers = (size: number) => {
  const out = Array<number>(size);
  canonicalSlots(size).forEach((slot, power) => { out[slot] = power + 1; });
  return out;
};
const pack = (power: number) => 'draw-' + [33, 17, 9, 5, 3].find((n) => power >= n);
const seat = (paint: Paint) => (power: number): Tone => (power < 3 ? 'fixed' : paint(pack(power)));

/** Подпись справа от последней встречи дерева. */
const Ends = ({ x, y, w, h, hot, children }: Box & { hot?: boolean; children: ReactNode }) => <Title x={x + w + 6} y={y + h / 2 + 4} hot={hot}>{children}</Title>;

/** Матч за третье место — под последней встречей дерева. */
function Third({ x, y, w, h, tone }: Box & { tone: Tone }) {
  const bar = barOf(w);
  return (
    <g>
      <Bar x={x + w - bar} y={y + h / 2 + 20} w={bar} h={12} tone={tone} />
      <Title x={x + w + 6} y={y + h / 2 + 30} hot={tone === 'hot'}>3–4</Title>
    </g>
  );
}

type Art = { v: BracketSettings; paint: Paint; w: number; h: number };

function Single({ v, paint, w, h }: Art) {
  const main = { x: 0, y: 0, w: w * 0.62, h };
  return (
    <>
      <Tree {...main} slots={powers(32)} tone={seat(paint)} />
      <Ends {...main}>1–2</Ends>
      <Third {...main} tone={paint('third', v.thirdPlace)} />
      <Bands x={main.w + 56} y={0} w={w - main.w - 56} h={h + 22} list={['5–8', '9–16', '17–32']} cols={1} tone={paint('places', v.playPlaces)} />
    </>
  );
}

function Double({ v, paint, w, h }: Art) {
  // Лист на 48: сильнейшие шестнадцать ждут во втором круге.
  const slots = powers(64).map((p) => (p > 48 ? null : p));
  const third = paint('third', v.thirdPlace);
  const upper = { x: 0, y: 20, w: w * 0.48, h: h - 20 };
  const rx = upper.w + 52;
  const lower = { x: rx, y: 20, w: w - rx - 30, h: h * 0.42 };
  return (
    <>
      <Title x={0} y={10}>Верхняя сетка</Title>
      <Tree {...upper} slots={slots} tone={seat(paint)} />
      <Ends {...upper}>1–2</Ends>
      <Title x={rx} y={10}>Нижняя сетка</Title>
      <Tree {...lower} slots={range(16)} tone={() => 'base'} end={third} />
      <Ends {...lower} hot={third === 'hot'}>3–4</Ends>
      <Bands x={rx} y={h * 0.42 + 48} w={w - rx + 22} h={h * 0.58 - 26} list={['5–8', '9–16', '17–32', '33–48']} cols={2} tone={paint('places', v.playPlaces)} />
    </>
  );
}

/** Тянет ли группа `i` из `of` вместе с первыми в ряду места `place`: чётные ряды «змейка» заполняет с конца (п. 4.7.2.3: 9–12 — в группы 5–8). */
const together = (v: BracketSettings, i: number, of: number, place: number) => !v.drawPot || (place % 2 ? i : of - 1 - i) < v.drawPot;

function Groups({ v, paint, w, h }: Art) {
  const row = v.drawPlaces.find((p) => p > 0) ?? 2;
  const tone = (group: number, place: number): Tone => {
    if (paint('size') === 'hot') return group ? 'base' : 'hot';
    if (paint('pot') === 'hot') return place === row && together(v, group, 8, row) ? 'hot' : 'base';
    if (place === 1) return 'fixed';
    const own = paint('draw-' + place);
    return place === v.groupSize && own !== 'hot' && paint('draw-0') !== 'base' ? paint('draw-0') : own;
  };
  const [cw, ch] = [(w - 36) / 4, (h - 12) / 2];
  const line = (ch - 34) / v.groupSize;
  return range(8).map((g) => {
    const [x, y] = [(g % 4) * (cw + 12), Math.floor(g / 4) * (ch + 12)];
    const hot = g === 0 && paint('size') === 'hot';
    return (
      <g key={g}>
        <rect x={x + 1} y={y + 1} width={cw - 2} height={ch - 2} rx={8} className={'fill-none ' + (hot ? 'stroke-qtt-teal' : 'stroke-neutral-200')} strokeWidth={1.2} />
        <Title x={x + 12} y={y + 18} hot={hot}>{g + 1}</Title>
        {range(v.groupSize).map((r) => <Bar key={r} x={x + 12} y={y + 28 + r * line} w={cw - 24} h={Math.min(line * 0.62, 22)} tone={tone(g, r + 1)} />)}
      </g>
    );
  });
}

function Pools({ v, paint, w, h }: Art) {
  const table = v.format === 'group_playoff';
  const shown = Math.min(v.poolCount, 6);
  const q = v.poolCount * v.poolAdvance;
  const whole = paint('final');
  const main: Tone = whole === 'hot' ? 'hot' : 'base';
  const third = paint('third', v.thirdPlace);
  const lower = paint('lower', v.lowerFinal);
  const two = v.finalFormat === 'double_elimination';
  const counted = paint('count') === 'hot';
  const cell = (pool: number, i: number): Tone => {
    if (paint('pot') === 'hot') return i === 1 && together(v, pool, shown, 2) ? 'hot' : 'base';
    if (i === 0) return 'fixed';
    return i === 7 && paint('draw-0') !== 'base' && paint('draw-2') !== 'hot' ? paint('draw-0') : paint('draw-2');
  };
  const bands = [[5, 8], [9, 16], [17, 32], [33, 64]].filter(([lo]) => lo <= q).slice(0, 3).map(([lo, hi]) => `${lo}–${Math.min(hi, q)}`);
  // Слева подгруппы, справа финал, места под ним и сетка следующих; всё — долями карточки.
  const more = v.poolCount > shown;
  const bw = w * 0.27;
  const pitch = (h - (more ? 18 : 0) + 10) / shown;
  const bh = pitch - 10;
  const mid = (g: number) => g * pitch + bh / 2;
  const rx = bw + 44;
  const rw = w - rx;
  const final = { x: rx, y: 20, w: two ? rw * 0.54 : rw - 34, h: h * 0.42 - 20 };
  const low = { x: rx + rw * 0.62, y: 20, w: rw * 0.38 - 28, h: h * 0.3 };
  const next = { x: rx, y: h * 0.74 + 18, w: rw - 34, h: h * 0.26 - 18 };
  const inner = bw - 24;
  const rowH = (bh - 14) / 4;
  const high = Math.min(rowH * 0.62, 14);
  return (
    <>
      {range(shown).map((g) => {
        const y = g * pitch;
        return (
          <g key={g}>
            <rect x={1} y={y + 1} width={bw - 2} height={bh - 2} rx={8} className={'fill-none ' + (counted ? 'stroke-qtt-teal' : 'stroke-neutral-300')} strokeWidth={counted ? 2 : 1.2} strokeDasharray={counted ? undefined : '3 3'} />
            {table ? range(4).flatMap((r) => range(4).map((c) => (
              <Bar key={`${r}-${c}`} x={c ? 12 + inner * (0.24 + (c - 1) * 0.09) : 12} y={y + 7 + r * rowH + (rowH - high) / 2} w={inner * (c ? 0.07 : 0.2)} h={high} tone={paint('play') === 'hot' ? 'hot' : c ? (c - 1 === r ? 'off' : 'base') : cell(g, r)} />
            ))) : range(8).map((i) => <Bar key={i} x={12 + (i % 2) * inner * 0.27} y={y + 7 + Math.floor(i / 2) * rowH + (rowH - high) / 2} w={inner * 0.23} h={high} tone={paint('play') === 'hot' ? 'hot' : cell(g, i)} />)}
            <path d={`M${12 + inner * 0.53} ${mid(g)}h${inner * 0.09}`} className="stroke-neutral-300" strokeWidth={1.2} />
            {range(v.poolAdvance).map((i) => (
              <Bar key={i} x={12 + inner * (0.66 + Math.floor(i / 4) * 0.18)} y={y + 7 + (i % 4) * rowH + (rowH - high) / 2} w={inner * (v.poolAdvance > 4 ? 0.16 : 0.34)} h={high} tone={paint('advance')} />
            ))}
          </g>
        );
      })}
      {more && <Title x={12} y={h - 2} hot={counted}>+{v.poolCount - shown}</Title>}
      {/* Вышедшие из всех подгрупп — в один финал. */}
      <path d={`M${bw + 18} ${mid(0)}V${mid(shown - 1)}M${bw + 18} ${final.y + final.h / 2}h16` + range(shown).map((g) => `M${bw} ${mid(g)}h18`).join('')} className="fill-none stroke-neutral-300" strokeWidth={1.2} />
      <Title x={rx} y={10} hot={main === 'hot'}>Финал</Title>
      <Tree {...final} slots={powers(16)} tone={(p) => (main === 'hot' ? 'hot' : p < 3 ? 'fixed' : paint('draw--1'))} line={main} end={main} />
      {two ? (
        <>
          <Title x={low.x} y={10} hot={main === 'hot'}>Нижняя сетка</Title>
          <Tree {...low} slots={range(8)} tone={() => main} line={main} end={third === 'base' ? main : third} />
          <Ends {...low} hot={third === 'hot'}>3–4</Ends>
        </>
      ) : (
        <Third {...final} tone={third} />
      )}
      <Bands x={rx} y={h * 0.47} w={rw + 22} h={h * 0.24 + 12} list={bands} cols={bands.length} tone={paint('places', v.playPlaces)} />
      <Title x={rx} y={h * 0.74 + 8} hot={lower === 'hot'}>{q + 1}–{2 * q}</Title>
      <Tree {...next} slots={range(8)} tone={() => lower} line={lower} end={lower} />
    </>
  );
}

export function SettingsArt({ value: v, part }: { value: BracketSettings; part: string | null }) {
  const paint: Paint = (key, on = true) => {
    if (part === key || (part === 'draw' && key.startsWith('draw-'))) return 'hot';
    if (!on) return 'off';
    return key.startsWith('draw-') && v.drawPlaces.includes(Number(key.slice(5))) ? 'soft' : 'base';
  };
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<[number, number] | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize([el.clientWidth, el.clientHeight]));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const Draw = v.format === 'groups' ? Groups : v.format === 'pools' || v.format === 'group_playoff' ? Pools : v.format === 'single_elimination' ? Single : v.format === 'double_elimination' ? Double : null;
  return (
    <div ref={box} className="relative min-h-0 w-full" aria-hidden>
      {size && Draw && (
        <svg width={size[0]} height={size[1]} className="absolute inset-0">
          <Draw v={v} paint={paint} w={size[0]} h={size[1]} />
        </svg>
      )}
    </div>
  );
}
