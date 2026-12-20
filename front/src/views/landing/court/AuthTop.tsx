'use client';

import { CourtHeader } from './CourtHeader';
import { themeStyle, THEMES } from './themes';
import { Tongue } from './Tongue';

/** Шапка сайта и «язычок» со знаком на титульных страницах — входе, регистрации, приглашении ✳ 21.12.2026 (просьба владельца
 *  продукта: «с шапкой»). Цвета сайта — переменными: рамки сайта (`SiteChrome`) на этих страницах нет. */
export function AuthTop() {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-30 [&>*]:pointer-events-auto" style={themeStyle(THEMES[0])}>
      <CourtHeader split />
      <Tongue />
    </div>
  );
}
