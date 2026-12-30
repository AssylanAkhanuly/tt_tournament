'use client';

/* Жеребьёвка ✳ (30.12.2026, просьба владельца продукта; ENGINE.md «Жеребьёвка групп», «Жеребьёвка сетки»). Экран главного судьи: он называет
   игрока, игрок подходит и касается карты рубашкой вверх — карта переворачивается, на ней группа, подгруппа или позиция сетки. Кто тянет — первый в очереди;
   не подошёл — судья выбирает другого. Что под картой, решает сервер в момент касания. */

import { AlertDialog, Button, toast } from '@heroui/react';
import { CalendarClock, Check, SlidersHorizontal } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';

import { drawRest, dropDraw, pickCard, type GroupDraw, type Schedule } from '@/entities/tournament';
import logoInverse from '@/shared/kit/brand/qtt-logo-inverse.svg';
import { shortName } from '@/shared/lib/name';
import { AlertSheet } from '@/shared/ui/ModalSheet';
import { SideAvatar } from '@/shared/ui/SideAvatar';

import { DrawQueue } from './DrawQueue';
import { FloatingPage } from './FloatingPage';
import { toneAt } from './groupTone';

/** Сколько открытая карта лежит на виду, прежде чем подойдёт следующий. */
const SHOWN_MS = 1800;

/** Вопрос перед тем, что не вернуть. */
export function Confirm({ title, text, action, onConfirm, testId, children }: { title: string; text: string; action: string; onConfirm: () => void; testId: string; children: ReactNode }) {
  return (
    <AlertDialog>
      {children}
      <AlertSheet className="rounded-xl" testId={testId + '-dialog'}>
        <AlertDialog.Header>
          <AlertDialog.Icon status="warning" />
          <AlertDialog.Heading>{title}</AlertDialog.Heading>
        </AlertDialog.Header>
        <AlertDialog.Body>
          <p className="m-0 text-[14px]">{text}</p>
        </AlertDialog.Body>
        <AlertDialog.Footer>
          <Button slot="close" variant="tertiary" className="rounded-xl">
            Отмена
          </Button>
          <Button slot="close" variant="primary" className="rounded-xl" onPress={onConfirm} data-testid={testId + '-confirm'}>
            {action}
          </Button>
        </AlertDialog.Footer>
      </AlertSheet>
    </AlertDialog>
  );
}

/** Карт мало — крупные, чтобы попасть пальцем; много — все на экране. */
const cardSize = (n: number) => (n <= 4 ? 'w-36 max-md:w-[calc(50%-0.5rem)] max-md:max-w-36' : n <= 8 ? 'w-28 max-md:w-20' : n <= 16 ? 'w-24 max-md:w-16' : 'w-16 max-md:w-14');

function Card({ size, label, group, dim, disabled, onPick, index }: { size: string; label: string; group: string | null; dim: boolean; disabled: boolean; onPick: () => void; index: number }) {
  const face = 'absolute inset-0 flex items-center justify-center rounded-2xl [backface-visibility:hidden]';
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onPick}
      aria-label={group ? label + ' ' + group : 'Карта ' + (index + 1)}
      data-testid="draw-card"
      data-open={group ?? undefined}
      className={
        size + ' aspect-[5/7] touch-manipulation rounded-2xl outline-none transition duration-300 [perspective:900px] focus-visible:ring-2 focus-visible:ring-qtt-peach focus-visible:ring-offset-2 ' +
        (dim ? 'opacity-30' : disabled ? '' : 'hover:ring-4 hover:ring-qtt-teal active:ring-4 active:ring-qtt-teal')
      }
    >
      <span className={'relative block size-full transition-transform duration-500 [transform-style:preserve-3d] motion-reduce:transition-none ' + (group ? '[transform:rotateY(180deg)]' : '')}>
        <span className={face + ' bg-brand-900 shadow-md ring-1 ring-inset ring-white/20'}>
          <img src={logoInverse.src ?? logoInverse} alt="" className="w-2/3" draggable={false} />
        </span>
        <span className={face + ' flex-col bg-white shadow-lg ring-2 ring-inset ring-qtt-teal [transform:rotateY(180deg)] [container-type:inline-size]'}>
          {/* Кегль — от ширины карты: «AQ» помещается и на самой маленькой. */}
          <span className="text-[length:clamp(0.625rem,14cqw,0.875rem)] text-neutral-500">{label}</span>
          <span className="text-[length:min(3rem,46cqw)] leading-tight font-bold text-sky-950">{group}</span>
        </span>
      </span>
    </button>
  );
}

/** Сетка, как она заполняется: пары первого круга по частям, номер — позиция листа. */
function DrawBracket({ parts, last }: { parts: GroupDraw['bracket']; last: string | null }) {
  return (
    <div className={'grid shrink-0 gap-3 sm:grid-cols-2 ' + (parts.length > 2 ? 'xl:grid-cols-4' : '')} data-testid="draw-bracket">
      {parts.map((part, i) => (
        <section key={part.title} className="overflow-hidden rounded-2xl bg-white" data-testid="draw-part">
          <h3 className={'m-0 px-4 py-2 text-[13px] font-semibold text-sky-950 ' + toneAt(i).head}>{part.title}</h3>
          <div className="divide-y divide-neutral-200 px-4 py-1">
            {part.slots.filter((_, k) => k % 2 === 0).map((a, k) => (
              <div key={k} className="py-2">
                {[a, part.slots[2 * k + 1]].map((v) => (
                  <div key={v === a ? 0 : 1} className="flex h-10 items-center gap-2 text-[13px]" data-testid="draw-slot" data-position={v.position} data-player={v.player?.id}>
                    <span className="w-5 shrink-0 text-right text-[12px] text-neutral-400 tabular-nums">{v.position || ''}</span>
                    {v.player ? (
                      <span className={'flex min-w-0 items-center gap-2 ' + (last === v.player.id ? 'font-semibold text-qtt-teal' : 'text-neutral-800')} title={[v.player.name, v.player.region].filter(Boolean).join(' · ')}>
                        <SideAvatar person={v.player} />
                        <span className="truncate">{shortName(v.player.name)}</span>
                      </span>
                    ) : v.bye ? (
                      <span className="text-neutral-400">Без соперника</span>
                    ) : null}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

export function DrawBoard({
  draw, tournamentId, busy, run, onChange, onRetime, onBuild,
}: {
  draw: GroupDraw;
  tournamentId: string;
  busy: boolean;
  run: (action: () => Promise<Schedule>) => Promise<void>;
  onChange: (s: Schedule) => void;
  /** Вернуться к столам, дням и часам — жребий остаётся. У финала расписание уже есть. */
  onRetime?: () => void;
  onBuild: () => void;
}) {
  const [chosen, setChosen] = useState<string | null>(null);
  const [open, setOpen] = useState<{ card: number; group: string | null } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const player = draw.queue.find((p) => p.id === chosen) ?? draw.queue[0];

  async function pick(card: number) {
    if (open || !player) return;
    setOpen({ card, group: null });
    try {
      const next = await pickCard(tournamentId, player.id, card);
      // Группу берём из ответа: последнего в корзине сервер ставит сам, поэтому ищем самого игрока.
      const at = next.draw?.groups.find((g) => g.players.some((p) => p.id === player.id))?.name
        ?? next.draw?.bracket.flatMap((b) => b.slots).find((v) => v.player?.id === player.id)?.position;
      setOpen({ card, group: at === undefined ? null : String(at) });
      timer.current = setTimeout(() => { setOpen(null); setChosen(null); onChange(next); }, SHOWN_MS);
    } catch (e) {
      setOpen(null);
      toast.danger((e as Error).message);
    }
  }

  const taking = !draw.done && !draw.stale && player;
  return (
    <div className="flex min-h-0 flex-1 flex-col" data-testid="draw" data-left={draw.left} data-page-top>
      <FloatingPage page footer={<>
        <Confirm title="Сбросить жеребьёвку?" text="Все вытянутые карты сбросятся." action="Сбросить" testId="draw-drop" onConfirm={() => void run(() => dropDraw(tournamentId))}>
          <Button variant="tertiary" className="rounded-xl" isDisabled={busy || !!open} data-testid="draw-drop">
            Сбросить
          </Button>
        </Confirm>
        {draw.done && !draw.stale ? (
          <div className="flex gap-2">
            {onRetime && (
              <Button variant="outline" className="rounded-xl" isDisabled={busy} onPress={onRetime} data-testid="draw-retime">
                <SlidersHorizontal size={16} /> Время
              </Button>
            )}
            <Button variant="primary" className="rounded-xl" isDisabled={busy} onPress={onBuild} data-testid="draw-build">
              {onRetime ? <CalendarClock size={16} /> : <Check size={16} />} {onRetime ? 'Сформировать' : 'Готово'}
            </Button>
          </div>
        ) : taking ? (
          <Confirm title="Дотянуть автоматически?" text={'Карты за оставшихся откроет система: ' + draw.left + '.'} action="Дотянуть" testId="draw-rest" onConfirm={() => void run(() => drawRest(tournamentId))}>
            <Button variant="outline" className="rounded-xl" isDisabled={busy || !!open} data-testid="draw-rest">
              Автоматически
            </Button>
          </Confirm>
        ) : null}
      </>}>
      <div className="flex flex-col gap-5 p-6 max-md:gap-4 max-md:p-4">
        {draw.stale && (
          <p className="m-0 rounded-2xl bg-amber-50 px-5 py-4 text-[14px] text-amber-800 ring-1 ring-amber-200" data-testid="draw-stale">
            Состав изменился — начните жеребьёвку заново.
          </p>
        )}
        {taking && (
          <section className="flex flex-col items-center gap-6 rounded-3xl bg-white px-6 py-6 max-md:px-4">
            <header className="flex w-full flex-wrap items-center justify-between gap-4">
              <div className="flex min-w-0 items-center gap-4" data-testid="draw-player" data-id={player.id}>
                <SideAvatar person={player} size="md" />
                <div className="min-w-0">
                  <p className="m-0 text-2xl leading-tight font-bold text-sky-950 max-md:text-xl">{player.name}</p>
                  <p className="m-0 text-[14px] text-neutral-500">{[player.region, player.rating?.toFixed(2)].filter(Boolean).join(' · ')}</p>
                </div>
              </div>
              <div className="text-right text-[14px] text-neutral-500">
                <p className="m-0 text-[16px] font-semibold text-sky-950" data-testid="draw-place">{draw.heading}</p>
                <p className="m-0">Осталось: {draw.left}</p>
              </div>
            </header>
            <div className="flex w-full flex-wrap justify-center gap-4 max-md:gap-3" data-testid="draw-cards">
              {Array.from({ length: player.cards }, (_, i) => (
                <Card
                  key={player.id + i}
                  index={i}
                  label={draw.card}
                  size={cardSize(player.cards)}
                  group={open?.card === i ? open.group : null}
                  dim={!!open && open.card !== i}
                  disabled={!!open || busy}
                  onPick={() => void pick(i)}
                />
              ))}
            </div>
          </section>
        )}
        {taking && draw.queue.length > 1 && <DrawQueue queue={draw.queue} current={player.id} disabled={!!open} onChoose={setChosen} />}
        {draw.bracket.length > 0 && <DrawBracket parts={draw.bracket} last={draw.last} />}
        {draw.groups.length > 0 && (<div className="grid shrink-0 grid-cols-[repeat(auto-fill,minmax(12.5rem,1fr))] gap-3" data-testid="draw-groups">
          {draw.groups.map((g, i) => (
            <section key={g.name} className="overflow-hidden rounded-2xl bg-white" data-testid="draw-group" data-name={g.name}>
              <h3 className={'m-0 px-4 py-2 text-[13px] font-semibold text-sky-950 ' + toneAt(i).head}>{draw.card} {g.name}</h3>
              <ol className="m-0 list-none px-4 py-2">
                {g.players.map((p) => (
                  <li key={p.id} className={'flex items-center gap-2 py-1 text-[13px] ' + (draw.last === p.id ? 'font-semibold text-qtt-teal' : 'text-neutral-800')} title={[p.name, p.region].filter(Boolean).join(' · ')}>
                    <SideAvatar person={p} />
                    <span className="truncate">{shortName(p.name)}</span>
                  </li>
                ))}
              </ol>
            </section>
          ))}
        </div>)}
      </div>
      </FloatingPage>
    </div>
  );
}
