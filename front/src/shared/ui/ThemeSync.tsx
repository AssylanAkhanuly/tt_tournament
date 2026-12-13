'use client';

/* Класс темы при переходах внутри приложения ✳ (14.12.2026): скрипт в `<head>` ставит его один раз при загрузке, а
   переход из кабинета спортсмена в другой (или обратно) страницу не перезагружает. */

import { usePathname } from 'next/navigation';
import { useEffect } from 'react';

import { applyTheme } from '@/shared/lib/theme';

export function ThemeSync() {
  const path = usePathname();
  useEffect(() => applyTheme(path), [path]);
  return null;
}
