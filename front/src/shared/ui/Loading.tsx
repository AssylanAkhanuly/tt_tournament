'use client';

/* Загрузка — крутилка, а не текст «Загрузка…» ✳ (07.12.2026, просьба владельца продукта: «везде спиннер»). Один
   компонент на приложение: `Spinner` HeroUI по центру места, подпись — для читалки. */

import { Spinner } from '@heroui/react';

export function Loading({ className = 'py-6' }: { className?: string }) {
  return (
    <div className={'flex justify-center ' + className} role="status" aria-label="Загрузка" data-testid="loading">
      <Spinner size="sm" />
    </div>
  );
}
