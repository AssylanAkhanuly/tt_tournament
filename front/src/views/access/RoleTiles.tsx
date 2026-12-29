'use client';

/* Плитки выбора роли ✳ (29.12.2026): одни у регистрации (`RegisterView`) и у «Добавить роль» (`AddRoleView`). Роль, которая
   у человека уже есть (`taken`), видна, но не выбирается. */

import { Check } from 'lucide-react';

import type { SignupAs } from '@/entities/access';

/** Снимки в духе агентского репортажа — сгенерированы fal.ai (21.12.2026, nano-banana 2.1; просьба владельца продукта: «не
 *  настоящие, сгенерировать»): люди вымышленные, взрослые, без надписей на форме. `focus` — где на снимке человек. */
const ROLES: { id: SignupAs; label: string; image: string; focus: string }[] = [
  { id: 'player', label: 'Спортсмен', image: '/register/player-press.webp', focus: 'object-[62%_30%]' },
  { id: 'referee', label: 'Судья', image: '/register/referee-press.webp', focus: 'object-[72%_35%]' },
  // Представитель команды ЕЛНТ ✳ 29.12.2026; снимок — с главной сайта («Сборные»).
  { id: 'team', label: 'Команда', image: '/landing/more/teams.webp', focus: 'object-[45%_30%]' },
];

interface Props {
  label: string;
  value: SignupAs | null;
  onPick: (as: SignupAs) => void;
  taken?: SignupAs[];
  testId: string;
  /** Крупные плитки — когда они и есть страница («Добавить роль»). */
  large?: boolean;
}

export function RoleTiles({ label, value, onPick, taken = [], testId, large = false }: Props) {
  return (
    <div role="radiogroup" aria-label={label} className={'grid grid-cols-3 max-md:gap-2 ' + (large ? 'gap-5' : 'gap-3')} data-testid={testId}>
      {ROLES.map((r) => {
        const on = r.id === value;
        const has = taken.includes(r.id);
        return (
          <button
            key={r.id}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={has}
            onClick={() => onPick(r.id)}
            className={'group relative isolate flex flex-col justify-end overflow-hidden rounded-3xl bg-sky-950 p-4 text-left text-white outline-offset-2 outline-(--accent) focus-visible:outline-2 disabled:cursor-not-allowed disabled:opacity-55 max-md:p-3 ' + (large ? 'h-72 max-md:h-44' : 'h-40')}
            data-testid={testId + '-' + r.id}
          >
            {/* Снимок фоном, в своих цветах; выбранный чуть приближается и сдвигается, у добавленной роли — серый. */}
            <img
              src={r.image}
              alt=""
              aria-hidden
              className={
                'pointer-events-none absolute inset-0 -z-10 size-full object-cover transition-[transform,filter] duration-700 ease-out ' +
                r.focus +
                (has ? ' grayscale' : on ? ' scale-110 -translate-x-[3%]' : ' scale-100 brightness-75 group-hover:brightness-90')
              }
            />
            <span aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(to_top,rgb(12_20_57/0.85),transparent_65%)]" />
            <span aria-hidden className={'pointer-events-none absolute inset-0 rounded-3xl border-3 transition-colors duration-300 ' + (on ? 'border-(--accent)' : 'border-transparent')} />
            <span className="relative text-[1.0625rem] font-semibold max-md:text-[0.8125rem]">{r.label}</span>
            {has && (
              <span className="relative flex items-center gap-1 text-[0.8125rem] max-md:text-xs">
                <Check aria-hidden className="size-3.5" />
                Добавлена
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
