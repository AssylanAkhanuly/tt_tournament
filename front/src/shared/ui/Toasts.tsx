'use client';

/* Тосты ✳ (30.11.2026, решение владельца продукта: «вместо значка — тост с сообщением об успехе»). Одно место
   на приложение (`app/layout.tsx`); показывают `toast.success(…)` из `@heroui/react`. Сверху — на телефоне внизу
   кнопки экрана, а наверху свободно. */

import { Toast } from '@heroui/react';

export function Toasts() {
  return <Toast.Provider placement="top" />;
}
