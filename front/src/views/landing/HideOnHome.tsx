'use client';

import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

/** Прячет обёрнутое на главной ✳ (16.12.2026): у главной свои шапка и подвал по образцу toulousefc.com
 *  (`LandingView`), общие шапка и подвал сайта нужны только остальным страницам. */
export function HideOnHome({ children }: { children: ReactNode }) {
  return usePathname() === '/' ? null : children;
}
