'use client';

/* «Аттестация» до теста ✳ (08.12.2026; образцы владельца продукта — дашборд «Go premium» и карточки «My Products»):

   - баннер во всю ширину: «Аттестация судей», факты строкой (вопросов, минут, проходной, попыток), «Начать тест»,
     справа — иллюстрация (`/attestation/hero.webp`; пока её нет — композиция из значков);
   - рядом с баннером — «Допуск»: кольцо делений, как у медкарты, без внутренней дуги — оставшиеся дни, дата;
   - «Темы теста» — карточками в ленте, листается вбок (стрелки и прокрутка): картинка темы
     (`/attestation/topics/N.webp`; нет — значок на цветной подложке) и название — без чисел (просьба владельца
     продукта);
   - внизу — «Попытки» таблицей: дата, итог, балл полосой с отметкой порога.

   Правил абзацем нет — они на странице теста, на «Перед началом». */

import { Button, Chip } from '@heroui/react';
import { BookOpen, ChevronLeft, ChevronRight, ClipboardCheck, Flag, GitFork, Play, Ruler, Target } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';

import { dmy, type Attempt, type MyAttestation } from '@/entities/attestation';
import { DataTable, type DataColumn } from '@/shared/ui/DataTable';

import { CARD, outcome, StateChip } from './parts';

/** Иллюстрация баннера: сгенерированная картинка; не загрузилась — композиция значков в тех же цветах. */
const HERO = '/attestation/hero.webp';

function HeroArt() {
  const [broken, setBroken] = useState(false);
  if (!broken)
    return (
      // eslint-disable-next-line @next/next/no-img-element -- статичная картинка из public, размер задан раскладкой
      <img src={HERO} alt="" onError={() => setBroken(true)} className="h-full w-full object-contain object-right" />
    );
  return (
    <div className="relative size-full" aria-hidden>
      <span className="absolute top-[18%] right-[30%] size-28 rotate-12 rounded-[28px] bg-white/80 shadow-xl" />
      <span className="absolute top-[26%] right-[33%] grid size-20 rotate-12 place-items-center rounded-2xl bg-brand-600 text-white shadow-lg">
        <ClipboardCheck size={40} />
      </span>
      <span className="absolute right-[14%] bottom-[18%] size-14 rounded-full bg-white shadow-lg" />
      <span className="absolute top-[12%] right-[10%] size-6 rounded-full bg-brand-200" />
      <span className="absolute bottom-[10%] left-[18%] size-9 rotate-45 rounded-xl bg-brand-100" />
    </div>
  );
}

/** Кольцо доли: допуск (дни) и балл попытки. */
function Ring({ share, tone, children }: { share: number; tone: string; children: ReactNode }) {
  const r = 26;
  const c = 2 * Math.PI * r;
  return (
    <span className="relative grid size-16 shrink-0 place-items-center">
      <svg viewBox="0 0 64 64" className="absolute inset-0 size-full -rotate-90" aria-hidden>
        <circle cx="32" cy="32" r={r} fill="none" strokeWidth="6" className="stroke-neutral-100" />
        {share > 0 && (
          <circle cx="32" cy="32" r={r} fill="none" strokeWidth="6" strokeLinecap="round" strokeDasharray={`${c * Math.min(1, share)} ${c}`} className={tone} />
        )}
      </svg>
      <span className="text-[13px] font-bold tabular-nums">{children}</span>
    </span>
  );
}

const TICKS = 90;

/** Кольцо делений, как у медкарты (`ClearanceGauge` профиля сборной), но без внутренней дуги ✳ (просьба владельца
    продукта): доля закрашенных делений — доля оставшегося срока, цвет — состояние допуска. */
function TickRing({ share, tone }: { share: number; tone: 'ok' | 'soon' | 'expired' | 'none' }) {
  const on = { ok: 'stroke-emerald-400', soon: 'stroke-amber-400', expired: 'stroke-qtt-coral', none: 'stroke-neutral-300' }[tone];
  return (
    <svg viewBox="0 0 200 200" className="absolute inset-0 size-full" aria-hidden>
      {Array.from({ length: TICKS }, (_, i) => {
        const a = (i / TICKS) * 2 * Math.PI - Math.PI / 2;
        return (
          <line
            key={i}
            x1={100 + 82 * Math.cos(a)}
            y1={100 + 82 * Math.sin(a)}
            x2={100 + 96 * Math.cos(a)}
            y2={100 + 96 * Math.sin(a)}
            strokeWidth="2.2"
            strokeLinecap="round"
            className={i / TICKS < share ? on : 'stroke-neutral-200'}
          />
        );
      })}
    </svg>
  );
}

/** Цвет и значок темы по порядку — как у образца: у каждой карточки своя шапка. */
const TOPIC_LOOK: { bg: string; ink: string; icon: ReactNode }[] = [
  {
    bg: 'bg-[color-mix(in_srgb,var(--color-qtt-lilac)_36%,transparent)]',
    ink: 'text-qtt-lilac',
    icon: <BookOpen size={34} />,
  },
  { bg: 'bg-brand-100', ink: 'text-qtt-teal', icon: <Target size={34} /> },
  {
    bg: 'bg-[color-mix(in_srgb,var(--color-qtt-coral)_40%,transparent)]',
    ink: 'text-qtt-coral',
    icon: <Flag size={34} />,
  },
  {
    bg: 'bg-[color-mix(in_srgb,var(--color-qtt-teal)_36%,transparent)]',
    ink: 'text-qtt-teal',
    icon: <Ruler size={34} />,
  },
  {
    bg: 'bg-[color-mix(in_srgb,var(--color-qtt-peach)_40%,transparent)]',
    ink: 'text-qtt-peach',
    icon: <GitFork size={34} />,
  },
];

/** Картинка темы по порядку (`/attestation/topics/N.webp`, N = 1…5 по кругу); нет файла — значок темы. */
function TopicArt({ k }: { k: number }) {
  const [broken, setBroken] = useState(false);
  const look = TOPIC_LOOK[k % TOPIC_LOOK.length];
  return (
    <div className={'relative grid h-36 place-items-center overflow-hidden ' + look.bg} aria-hidden>
      {broken ? (
        <>
          <span className={'absolute top-3 left-3 size-3 rounded-full bg-current opacity-30 ' + look.ink} />
          <span className={'absolute top-3 left-8 h-3 w-10 rounded-full bg-current opacity-20 ' + look.ink} />
          <span className={look.ink}>{look.icon}</span>
        </>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- статичная картинка из public
        <img src={`/attestation/topics/${(k % TOPIC_LOOK.length) + 1}.webp`} alt="" onError={() => setBroken(true)} className="size-full object-cover" />
      )}
    </div>
  );
}

const HISTORY: DataColumn<Attempt>[] = [
  {
    id: 'date',
    label: 'Дата',
    rowHeader: true,
    className: 'w-36',
    sortValue: (a) => a.finishedAt,
    descFirst: true,
    render: (a) => <span className="tabular-nums text-neutral-600">{dmy(a.finishedAt)}</span>,
  },
  {
    id: 'status',
    label: 'Итог',
    className: 'w-44',
    render: (a) => (
      <Chip size="sm" variant="soft" color={a.status === 'passed' ? 'success' : 'danger'}>
        {outcome(a.status)}
      </Chip>
    ),
  },
  {
    id: 'score',
    label: 'Балл',
    sortValue: (a) => (a.total ? (a.score ?? 0) / a.total : 0),
    render: (a) => {
      const share = a.total ? (a.score ?? 0) / a.total : 0;
      return (
        <div className="flex w-full items-center gap-4">
          <div className="relative h-2 min-w-0 flex-1 rounded-full bg-neutral-100">
            {share > 0 && (
              <div className={'h-full rounded-full ' + (a.status === 'passed' ? 'bg-emerald-500' : 'bg-qtt-coral')} style={{ width: `${share * 100}%` }} />
            )}
            <span
              className="absolute -top-1 h-4 w-0.5 rounded-full bg-neutral-400"
              style={{
                left: `${(a.total ? a.passScore / a.total : 0) * 100}%`,
              }}
              aria-hidden
            />
          </div>
          <span className="w-14 shrink-0 text-right font-semibold tabular-nums">
            {a.score ?? 0}/{a.total}
          </span>
        </div>
      );
    },
  },
];

const DAY = 86_400_000;

export function Overview({ d, onStart }: { d: MyAttestation; onStart: () => void }) {
  const canStart = d.attemptsLeft > 0 && d.total > 0;
  const until = d.clearance.validUntil;
  const [today] = useState(() => Date.now());
  const daysLeft = until ? Math.max(0, Math.ceil((Date.parse(until.slice(0, 10)) - today) / DAY)) : null;
  const validDays = d.settings.validityMonths * 30.4;
  const slider = useRef<HTMLDivElement>(null);
  const slide = (dir: 1 | -1) =>
    slider.current?.scrollBy({
      left: dir * slider.current.clientWidth * 0.8,
      behavior: 'smooth',
    });
  return (
    <div className="flex flex-col gap-6 p-4 max-md:pb-28 [&>*]:shrink-0">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <section className="relative isolate flex min-h-60 overflow-hidden rounded-3xl bg-[linear-gradient(120deg,var(--color-brand-50),color-mix(in_srgb,var(--color-brand-200)_70%,white))] max-md:flex-col">
          <div className="relative z-10 flex flex-col justify-center gap-3 p-8 max-md:p-6">
            <h1 className="m-0 text-[32px] leading-tight font-bold max-md:text-[24px]">Аттестация судей</h1>
            <p className="m-0 text-[14px] text-neutral-600">
              <span data-testid="attestation-total">{d.total}</span> вопросов · <span data-testid="attestation-minutes">{d.settings.minutes}</span> мин ·
              проходной <span data-testid="attestation-pass">{d.settings.passScore}</span> · попыток{' '}
              <span data-testid="attestation-attempts">{d.attemptsLeft}</span>
            </p>
            <Button
              variant="primary"
              size="lg"
              className="mt-2 self-start rounded-xl max-md:self-stretch"
              isDisabled={!canStart}
              onPress={onStart}
              data-testid="attestation-start"
            >
              <Play size={16} /> Начать тест
            </Button>
          </div>
          <div className="pointer-events-none absolute inset-y-0 right-0 w-[45%] max-md:relative max-md:h-48 max-md:w-full">
            <HeroArt />
          </div>
        </section>

        <section className={CARD + ' items-center gap-3 rounded-3xl p-6'}>
          <div className="flex w-full items-center justify-between gap-3">
            <h2 className="m-0 text-[15px] font-semibold">Допуск</h2>
            <StateChip state={d.clearance.state} />
          </div>
          <div className="relative aspect-square w-full max-w-44">
            <TickRing share={daysLeft !== null ? daysLeft / validDays : 0} tone={{ none: 'none', valid: 'ok', expiring: 'soon', expired: 'expired' }[d.clearance.state] as 'ok' | 'soon' | 'expired' | 'none'} />
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-[36px] leading-none font-semibold tabular-nums">{daysLeft ?? '—'}</span>
              <span className="mt-1 text-[12px] text-neutral-500">дней допуска</span>
            </div>
          </div>
          <span className="text-[13px] text-neutral-500">
            до{' '}
            <b className="font-semibold text-neutral-900 tabular-nums" data-testid="attestation-valid-until">
              {dmy(until)}
            </b>
          </span>
        </section>
      </div>

      <section data-testid="attestation-topics">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="m-0 text-[16px] font-semibold">Темы теста</h2>
          {d.topics.length > 1 && (
            <div className="flex gap-1">
              <Button isIconOnly size="sm" variant="ghost" aria-label="Назад" className="rounded-full" onPress={() => slide(-1)}>
                <ChevronLeft size={16} />
              </Button>
              <Button isIconOnly size="sm" variant="ghost" aria-label="Вперёд" className="rounded-full" onPress={() => slide(1)}>
                <ChevronRight size={16} />
              </Button>
            </div>
          )}
        </div>
        {d.topics.length ? (
          <div ref={slider} className="-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-smooth px-4 pb-2 [scrollbar-width:none]">
            {d.topics.map((t, k) => (
              <div key={t.title} className={CARD + ' w-64 shrink-0 snap-start overflow-hidden'} data-testid="attestation-topic-card">
                <TopicArt k={k} />
                <div className="flex flex-col gap-0.5 p-4">
                  <span className="text-[14px] leading-snug font-semibold">{t.title}</span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="m-0 text-[13px] text-neutral-500">Вопросов пока нет</p>
        )}
      </section>

      <section>
        <h2 className="m-0 mb-3 text-[16px] font-semibold">Попытки</h2>
        <div className={CARD + ' overflow-hidden'}>
          <DataTable
            ariaLabel="Попытки аттестации"
            testId="attestation-history"
            rows={d.history}
            columns={HISTORY}
            getId={(a) => a.id}
            empty="Попыток ещё не было"
            rowProps={(a) => ({
              'data-testid': 'attestation-attempt',
              'data-status': a.status,
            })}
          />
        </div>
      </section>
    </div>
  );
}
