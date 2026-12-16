'use client';

/* Блоки профиля на карточках ✳ (22.11.2026, решения владельца продукта):

   - **Личные встречи** (на месте «Ближайшего старта», решение владельца
     продукта 22.11.2026) — с кем спортсмен играл: соперник фамилией с
     инициалами, общий счёт личных встреч (победы : поражения, ведущий —
     зелёным, уступающий — коралловым) и три последних матча с ним — счётом
     на плашке цвета исхода. Соперники — по последней встрече, не больше
     пяти. Источник — рейтинговые матчи истории карточки (неотменённые);
     других матчей система не знает.
   - **Медкарта** — допуск полосой цвета состояния: зелёная — допущен (и до
     какого числа), персиковая — истекает в ближайшие 30 дней (**порог наш**),
     коралловая — истёк, серая — не внесён; ограничения и «Открыть медкарту».
   - **Спортивная карточка** — «Открыть» (психологу).
   Аттестация судьи в профиле — плиткой-показателем (`IndicatorTile`) ✳ (08.12.2026). */

import { Button, Tooltip } from '@heroui/react';
import { CalendarCheck, Zap } from 'lucide-react';
import type { ReactNode } from 'react';

import { dmy, type NationalMember } from '@/entities/national';
import type { RatingEntry } from '@/entities/rating';
import { shortName } from '@/shared/lib/name';

import { daysUntil, daysWord, Panel } from './ui';

const EXPIRING_DAYS = 30; // за сколько дней предупреждать об окончании допуска — значение наше

function Block({ title, testId, decor, children }: { title: string; testId: string; decor?: ReactNode; children: ReactNode }) {
  return (
    <Panel title={title} testId={testId} className={decor ? 'relative isolate overflow-hidden' : ''}>
      {decor}
      {children}
    </Panel>
  );
}


type Meeting = { id: number; won: boolean; score: string; at: string };
type Rival = { key: string; name: string; wins: number; losses: number; last: Meeting[] };

/** Соперники по рейтинговым матчам: `history` — от старых к новым. */
function rivals(history: RatingEntry[]): Rival[] {
  const by = new Map<string, Rival>();
  for (const h of history) {
    if (h.kind !== 'match' || !h.opponentName) continue;
    const key = h.opponent ?? h.opponentName;
    const r = by.get(key) ?? { key, name: h.opponentName, wins: 0, losses: 0, last: [] };
    if (h.won) r.wins += 1;
    else r.losses += 1;
    r.last = [{ id: h.id, won: !!h.won, score: h.score, at: h.occurredAt }, ...r.last].slice(0, 3);
    by.set(key, r);
  }
  // Порядок соперников — по последней встрече: её место в истории.
  const pos = new Map<string, number>();
  history.forEach((h, n) => {
    if (h.kind === 'match' && h.opponentName) pos.set(h.opponent ?? h.opponentName, n);
  });
  return [...by.values()].sort((a, b) => pos.get(b.key)! - pos.get(a.key)!).slice(0, 5);
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter((w) => /^\p{L}/u.test(w))
    .slice(0, 2)
    .map((w) => w.slice(0, 1))
    .join('')
    .toUpperCase();

/** Аватар встречи: снимок, если есть, иначе инициалы на круге. */
function Face({ name, src, tone }: { name: string; src?: string | null; tone: string }) {
  return (
    <span className={'grid size-8 shrink-0 place-items-center overflow-hidden rounded-full text-[11px] font-semibold ' + tone} aria-hidden>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src ? <img src={src} alt="" className="size-full object-cover" /> : initials(name)}
    </span>
  );
}

export function HeadToHead({ me, history }: { me: { name: string; avatar: string | null }; history: RatingEntry[] | null }) {
  const list = history ? rivals(history) : [];
  return (
    <Block title="Личные встречи" testId="profile-h2h">
      {!history ? null : list.length === 0 ? (
        <p className="m-0 text-[13px] text-neutral-500">Встреч нет</p>
      ) : (
        <ul className="m-0 flex list-none flex-col p-0">
          {list.map((r) => {
            const lead = r.wins > r.losses ? 'text-green-700' : r.wins < r.losses ? 'text-[color-mix(in_srgb,var(--color-qtt-coral)_75%,black)]' : 'text-neutral-700';
            return (
              // Карточка встречи: «имя · аватар · счёт · аватар · имя», под счётом —
              // три последних матча ✳ (22.11.2026, образец владельца продукта).
              <li key={r.key} className="flex flex-col gap-2 border-b border-neutral-100 py-3 first:pt-0 last:border-b-0 last:pb-0" data-testid="h2h-row" data-name={r.name}>
                <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
                  <span className="flex min-w-0 items-center justify-end gap-2">
                    <span className="truncate text-right text-[13px] font-medium" title={me.name}>
                      {shortName(me.name)}
                    </span>
                    <Face name={me.name} src={me.avatar} tone="bg-[color-mix(in_srgb,var(--color-qtt-violet)_24%,transparent)] text-qtt-violet" />
                  </span>
                  <span className={'px-1 text-[18px] font-semibold tabular-nums ' + lead} data-testid="h2h-score">
                    {r.wins}:{r.losses}
                  </span>
                  <span className="flex min-w-0 items-center gap-2">
                    <Face name={r.name} tone="bg-neutral-100 text-neutral-600" />
                    <span className="truncate text-[13px] font-medium" title={r.name}>
                      {shortName(r.name)}
                    </span>
                  </span>
                </div>
                <span className="flex justify-center gap-1" aria-label="Последние встречи">
                  {r.last.map((m) => (
                    <span
                      key={m.id}
                      title={dmy(m.at.slice(0, 10))}
                      className={
                        'rounded-md px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ' +
                        (m.won ? 'bg-green-50 text-green-700' : 'bg-[color-mix(in_srgb,var(--color-qtt-coral)_20%,transparent)] text-[color-mix(in_srgb,var(--color-qtt-coral)_75%,black)]')
                      }
                      data-testid="h2h-game"
                      data-won={m.won ? 'yes' : 'no'}
                    >
                      {m.score}
                    </span>
                  ))}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </Block>
  );
}

/* Шкала допуска — год ✳ (06.12.2026): срок допуска врач ставит до года вперёд, поэтому «полная» шкала — 365 дней;
   значение наше (в документах федерации шкалы нет), только для рисунка. */
const CLEARANCE_SCALE_DAYS = 365;
const TICKS = 90;

/** Кольцо допуска ✳ (06.12.2026, образец владельца продукта — виджет «Activity»): внешнее кольцо делений — доля
 *  оставшегося срока (цветом состояния), внутренняя дуга — та же доля градиентом бренда, в середине — дней осталось.
 *  У аттестации внутренней дуги нет ✳ (08.12.2026, просьба владельца продукта) — `arc={false}`. */
function ClearanceGauge({ share, tone, arc = true }: { share: number; tone: 'ok' | 'soon' | 'expired' | 'none'; arc?: boolean }) {
  const tick = { ok: 'stroke-emerald-400', soon: 'stroke-amber-400', expired: 'stroke-qtt-coral', none: 'stroke-neutral-300' }[tone];
  const r = 70;
  const c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 200 200" className="absolute inset-0 size-full" aria-hidden>
      <defs>
        <linearGradient id="clearance-arc" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" className="[stop-color:var(--color-qtt-coral)]" />
          <stop offset="0.55" className="[stop-color:var(--color-qtt-peach)]" />
          <stop offset="1" className="[stop-color:var(--color-qtt-lilac)]" />
        </linearGradient>
      </defs>
      {Array.from({ length: TICKS }, (_, i) => {
        const a = (i / TICKS) * 2 * Math.PI - Math.PI / 2;
        const on = i / TICKS < share;
        return (
          <line
            key={i}
            x1={100 + 84 * Math.cos(a)}
            y1={100 + 84 * Math.sin(a)}
            x2={100 + 96 * Math.cos(a)}
            y2={100 + 96 * Math.sin(a)}
            strokeWidth="1.6"
            strokeLinecap="round"
            className={on ? tick : 'stroke-neutral-200'}
          />
        );
      })}
      {arc && <circle cx="100" cy="100" r={r} fill="none" strokeWidth="9" className="stroke-brand-50" />}
      {arc && share > 0 && (
        <circle cx="100" cy="100" r={r} fill="none" strokeWidth="9" strokeLinecap="round" stroke="url(#clearance-arc)" strokeDasharray={`${c * share} ${c}`} transform="rotate(-90 100 100)" />
      )}
      <line x1="100" y1="2" x2="100" y2="22" strokeWidth="3" strokeLinecap="round" className="stroke-neutral-300" />
    </svg>
  );
}

type ClearanceTone = 'ok' | 'soon' | 'expired' | 'none';
const INK: Record<ClearanceTone, string> = { ok: 'text-emerald-700', soon: 'text-amber-700', expired: 'text-qtt-coral', none: 'text-neutral-500' };

/** Карточка срока допуска ✳ (08.12.2026): медкарта и аттестация судьи рисуются одной разметкой — слева значок
 *  (ограничения нагрузки, попытки), по центру название, справа дата окончания; кольцо — дней осталось; внизу кнопка. */
function ClearanceCard({ title, testId, chip, until, left, scaleDays, tone, stateLabel, dialTestId, dialStatus, action, arc = true }: {
  title: string;
  /** Внутренняя дуга кольца; у аттестации её нет. */
  arc?: boolean;
  testId: string;
  chip: ReactNode;
  until: string | null;
  /** Дней до конца срока; null — срока нет. */
  left: number | null;
  scaleDays: number;
  tone: ClearanceTone;
  stateLabel: string;
  dialTestId: string;
  dialStatus: string;
  action: ReactNode;
}) {
  const share = left !== null ? Math.max(0, Math.min(1, left / scaleDays)) : 0;
  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-neutral-200 bg-shell-page p-5" data-testid={testId}>
      <div className="flex items-center justify-between gap-2">
        {chip}
        <h3 className="m-0 text-[16px] font-semibold">{title}</h3>
        <span className="flex items-center gap-1 rounded-lg bg-brand-50 px-2.5 py-1 text-[13px] font-semibold text-brand-700 tabular-nums">
          <CalendarCheck size={15} />
          {until ? dmy(until).slice(0, 5) : '—'}
        </span>
      </div>
      <div className="relative mx-auto aspect-square w-full max-w-60">
        <ClearanceGauge share={share} tone={tone} arc={arc} />
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1" data-testid={dialTestId} data-status={dialStatus}>
          <span className={'text-[44px] leading-none font-semibold tabular-nums ' + INK[tone]}>{left !== null ? Math.max(0, left) : tone === 'expired' ? 0 : '—'}</span>
          <span className="text-[12px] text-neutral-500">{left !== null ? daysWord(Math.max(0, left)).replace(/^\d+\s/, '') + ' допуска' : ''}</span>
          <span className="mt-1 rounded-full border border-neutral-200 px-2.5 py-0.5 text-[12px] font-medium">{stateLabel}</span>
        </div>
      </div>
      {action}
    </section>
  );
}

export function MedStatus({ member, onOpenMedical }: { member: NationalMember; onOpenMedical: () => void }) {
  const { status, until } = member.clearance;
  const left = status === 'ok' && until ? daysUntil(until) : null;
  const tone: ClearanceTone = status === 'expired' ? 'expired' : status === 'none' ? 'none' : left !== null && left <= EXPIRING_DAYS ? 'soon' : 'ok';
  return (
    <ClearanceCard
      title="Медкарта"
      testId="profile-medical"
      chip={
        <Tooltip>
          <Tooltip.Trigger aria-label="Ограничения нагрузки" className="flex items-center gap-1 rounded-lg bg-amber-50 px-2.5 py-1 text-[14px] font-semibold text-amber-600">
            <Zap size={15} className="fill-current" />
            <span className="tabular-nums" data-testid="profile-limits">
              {member.limits || 'Нет'}
            </span>
          </Tooltip.Trigger>
          <Tooltip.Content>Ограничения нагрузки</Tooltip.Content>
        </Tooltip>
      }
      until={until}
      left={left}
      scaleDays={CLEARANCE_SCALE_DAYS}
      tone={tone}
      stateLabel={{ ok: 'Допущен', soon: 'Допуск истекает', expired: 'Допуск истёк', none: 'Допуск не внесён' }[tone]}
      dialTestId="clearance"
      dialStatus={status}
      action={
        <Button className="w-full rounded-xl" onPress={onOpenMedical} data-testid="profile-medical-open">
          Открыть медкарту
        </Button>
      }
    />
  );
}

export function SportLink({ onOpen }: { onOpen: () => void }) {
  return (
    <Block title="Спортивная карточка" testId="profile-sport">
      <Button className="w-full rounded-xl" onPress={onOpen} data-testid="profile-sport-open">
        Открыть
      </Button>
    </Block>
  );
}
