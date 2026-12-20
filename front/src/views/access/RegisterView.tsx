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
import { AuthScreen, FullScreen } from '@/shared/kit/app';
import { AuthTop } from '@/views/landing/court/AuthTop';

import { PrivacyLink, RegisterForm } from './RegisterForm';

/** Картинки — объёмные значки fal.ai (21.12.2026, nano-banana 2.1, фон снят BiRefNet), в цветах брендбука. */
const ROLES: { id: SignupAs; label: string; image: string }[] = [
  { id: 'player', label: 'Спортсмен', image: '/register/player.webp' },
  { id: 'referee', label: 'Судья', image: '/register/referee.webp' },
];

export function RegisterView({ as: initial }: { as: SignupAs }) {
  const [as, setAs] = useState<SignupAs>(initial);
  return (
    <FullScreen>
      <AuthScreen
        header={<AuthTop />}
        footer={
          <>
            <Link href="/login" className="text-[14px] font-medium text-sky-950 underline decoration-1 underline-offset-4 hover:no-underline">Уже есть аккаунт? Войти</Link>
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
            return (
              <button
                key={r.id}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setAs(r.id)}
                className={
                  'group relative isolate flex h-40 flex-col justify-end overflow-hidden rounded-3xl border-2 p-4 text-left outline-offset-2 outline-(--accent) transition-colors duration-300 focus-visible:outline-2 ' +
                  (on ? 'border-(--accent) bg-(--accent) text-white' : 'border-neutral-200 bg-(--bg) text-sky-950 hover:border-neutral-300')
                }
                data-testid={'register-as-' + r.id}
              >
                {/* Картинка — фоном плитки: крупно, уходит за правый и нижний край; под подписью — шторка. */}
                <img
                  src={r.image}
                  alt=""
                  aria-hidden
                  className={
                    'pointer-events-none absolute -right-4 -bottom-5 -z-10 h-[118%] w-auto max-w-none drop-shadow-[0_14px_18px_rgb(0_0_0/0.25)] transition-transform duration-500 ' +
                    (on ? '-rotate-6 scale-105' : 'rotate-0 scale-95 group-hover:-rotate-3')
                  }
                />
                <span
                  aria-hidden
                  className={
                    'absolute inset-0 -z-10 transition-colors duration-300 ' +
                    (on ? 'bg-[linear-gradient(90deg,var(--accent)_22%,transparent_62%)]' : 'bg-[linear-gradient(90deg,var(--bg)_22%,transparent_62%)]')
                  }
                />
                <span className="relative text-[17px] font-semibold max-md:text-[15px]">{r.label}</span>
                <span aria-hidden className={'mt-2 h-1 rounded-full transition-all duration-300 ' + (on ? 'w-10 bg-white' : 'w-5 bg-neutral-300')} />
              </button>
            );
          })}
        </div>
        <RegisterForm as={as} />
      </AuthScreen>
    </FullScreen>
  );
}
