'use client';

import { CourtHeader } from './CourtHeader';
import { themeStyle, THEMES } from './themes';

/** Шапка сайта на титульных страницах — входе, регистрации, приглашении ✳ 21.12.2026 (просьба владельца
 *  продукта: «с шапкой»). Цвета сайта — переменными: рамки сайта (`SiteChrome`) на этих страницах нет. */
export function AuthTop() {
  return (
    <div className="shrink-0" style={themeStyle(THEMES[0])}>
      <CourtHeader bare />
    </div>
  );
}
