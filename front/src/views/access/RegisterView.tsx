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
import { RoleTiles } from './RoleTiles';

export function RegisterView({ as: initial }: { as: SignupAs }) {
  // Только новая учётка ✳ 21.12.2026: вторую роль своей учётке добавляют в кабинете — «+ Добавить роль» (`AddRoleView`).
  const [as, setAs] = useState<SignupAs>(initial);
  return (
    <FullScreen>
      <AuthScreen
        header={<AuthTop />}
        footer={
          <>
            <Link href="/login" className="text-[0.875rem] font-medium text-sky-950 underline decoration-1 underline-offset-4 hover:no-underline">Уже есть аккаунт? Войти</Link>
            <PrivacyLink />
          </>
        }
      >
        <div className="mb-5 text-center text-2xl font-semibold tracking-tight" data-testid="register-title">
          Регистрация
        </div>
        <div className="mb-6">
          <RoleTiles label="Кто регистрируется" value={as} onPick={setAs} testId="register-as" />
        </div>
        <RegisterForm as={as} />
      </AuthScreen>
    </FullScreen>
  );
}
