'use client';

/* «Страница внутри рамки сайта» ✳ (03.12.2026, SITE.md «Соревнования, календарь, результаты, сборные»): публичный
   рейтинг гость открывает в шапке и подвале сайта, а председатель ГСК — в своём кабинете. Рамку кладёт макет
   маршрута (`app/rating/layout.tsx`), и экрану нужно знать, что она уже есть, — тогда своей шапки он не рисует. */

import { createContext, useContext } from 'react';

export const SiteFrameContext = createContext(false);

export const useInSiteFrame = () => useContext(SiteFrameContext);
