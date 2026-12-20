'use client';

/* Регистрация спортсмена (`/register`, flows/00 Э0.5) и судьи (`/register/referee`, Э0.7) ✳ (30.11.2026;
   ACCESS.md «Регистрация»). Та же титульная страница, что вход (`AuthScreen`; ✳ 21.12.2026 окраски формы судьи больше нет — просьба
   владельца продукта). Кто регистрируется — выбор
   «Спортсмен | Судья» над формой (✳ 21.12.2026 — две плитки со значками) ✳ (13.12.2026, просьба владельца продукта: на входе одна ссылка «Регистрация»);
   `/register/referee` открывает её с выбранным судьёй — туда ведут «Стать судьёй» публичных страниц.

   По флоу три шага — ИИН, код из SMS, анкета, и пароля нет. Smart Bridge не подключён (QUESTIONS 19),
   поэтому до него — ФИО руками, почта и пароль, как у остальных учёток (временно, ТЗ §2). Согласие на
   обработку персональных данных — отдельной строкой; второго согласия (на запрос в Smart Bridge) нет,
   как нет и запроса. Судье — регион постоянного учёта (Э0.7). После регистрации — сразу в кабинет.

   Спортсмен ✳ (20.12.2026) и судья ✳ (21.12.2026) — по шагам и с документом, одной формой `RegisterForm`. «Войти» и политика —
   внизу страницы, отдельно от главной кнопки ✳ 21.12.2026 (просьба владельца продукта). */

import Link from 'next/link';
import { useState } from 'react';

import type { SignupAs } from '@/entities/access';
import { useSession } from '@/entities/session';
import { AuthScreen, FullScreen } from '@/shared/kit/app';
import { AuthTop } from '@/views/landing/court/AuthTop';

import { AddRoleForm } from './AddRoleForm';
import { PrivacyLink, RegisterForm } from './RegisterForm';

/** Снимки в духе агентского репортажа — сгенерированы fal.ai (21.12.2026, nano-banana 2.1; просьба владельца продукта: «не
 *  настоящие, сгенерировать»): люди вымышленные, взрослые, без надписей на форме. `focus` — где на снимке человек. */
const ROLES: { id: SignupAs; label: string; image: string; focus: string }[] = [
  { id: 'player', label: 'Спортсмен', image: '/register/player-press.webp', focus: 'object-[62%_30%]' },
  { id: 'referee', label: 'Судья', image: '/register/referee-press.webp', focus: 'object-[72%_35%]' },
];

export function RegisterView({ as: initial }: { as: SignupAs }) {
  const [picked, setAs] = useState<SignupAs>(initial);
  // Вошедший добавляет себе вторую роль ✳ 21.12.2026 (`AddRoleForm`): своя роль на плитке помечена и не выбирается.
  const { user: session } = useSession();
  // «Другой аккаунт» ✳ 21.12.2026: вошедший заводит новую учётку обычной регистрацией; прежняя остаётся на устройстве.
  const [other, setOther] = useState(false);
  const user = other ? null : session;
  const held = new Set((user?.roles ?? []).map((r) => r.kind).filter((k): k is SignupAs => k === 'player' || k === 'referee'));
  const free = ROLES.find((r) => !held.has(r.id))?.id ?? null;
  const as = held.has(picked) && free ? free : picked;
  return (
    <FullScreen>
      <AuthScreen
        header={<AuthTop />}
        footer={
          <>
            {!session && (
              <Link href="/login" className="text-[14px] font-medium text-sky-950 underline decoration-1 underline-offset-4 hover:no-underline">Уже есть аккаунт? Войти</Link>
            )}
            {session && (
              <button type="button" onClick={() => setOther(!other)} className="text-[14px] font-medium text-sky-950 underline decoration-1 underline-offset-4 hover:no-underline" data-testid="register-other">
                {other ? 'Добавить роль своему аккаунту' : 'Зарегистрировать другой аккаунт'}
              </button>
            )}
            <PrivacyLink />
          </>
        }
      >
        <div className="mb-5 text-center text-2xl font-semibold tracking-tight" data-testid="register-title">
          Регистрация
        </div>
        <div role="radiogroup" aria-label="Кто регистрируется" className="mb-6 grid grid-cols-2 gap-3" data-testid="register-as">
          {ROLES.map((r) => {
            const on = r.id === as;
            const mine = held.has(r.id);
            return (
              <button
                key={r.id}
                type="button"
                role="radio"
                aria-checked={on}
                disabled={mine}
                onClick={() => setAs(r.id)}
                className={
                  'group relative isolate flex h-40 flex-col justify-end overflow-hidden rounded-3xl bg-sky-950 p-4 text-left text-white outline-offset-2 outline-(--accent) focus-visible:outline-2'
                }
                data-testid={'register-as-' + r.id}
                data-held={mine || undefined}
              >
                {/* Снимок фоном, в своих цветах; выбранный чуть приближается и сдвигается. */}
                <img
                  src={r.image}
                  alt=""
                  aria-hidden
                  className={
                    'pointer-events-none absolute inset-0 -z-10 size-full object-cover transition-[transform,filter] duration-700 ease-out ' +
                    r.focus +
                    (on ? ' scale-110 -translate-x-[3%]' : mine ? ' scale-100 brightness-50 grayscale' : ' scale-100 brightness-75 group-hover:brightness-90')
                  }
                />
                <span aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(to_top,rgb(12_20_57/0.85),transparent_65%)]" />
                <span aria-hidden className={'pointer-events-none absolute inset-0 rounded-3xl border-3 transition-colors duration-300 ' + (on ? 'border-(--accent)' : 'border-transparent')} />
                {mine && <span className="absolute top-3 left-3 rounded-full bg-white/90 px-2.5 py-1 text-[12px] font-semibold text-sky-950">Уже есть</span>}
                <span className="relative text-[17px] font-semibold max-md:text-[15px]">{r.label}</span>
              </button>
            );
          })}
        </div>
        {!user ? (
          <RegisterForm key={other ? 'other' : 'guest'} as={as} />
        ) : free ? (
          <AddRoleForm key={as} as={as} />
        ) : (
          <p className="m-0 text-center text-[14px] text-neutral-500" data-testid="add-role-done">Обе роли уже есть</p>
        )}
      </AuthScreen>
    </FullScreen>
  );
}
