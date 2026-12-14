import type { MetadataRoute } from 'next';

/* Манифест приложения ✳ (14.12.2026): «Установить на экран» на телефоне. Прежний `public/manifest.webmanifest` был от
   чужого проекта (SpinCoach) и ни одной страницей не подключался. Иконки — знак QTT (`public/icon-*.png`, отрисованы из
   `app/icon.svg`), цвета — тёмно-синий бренда. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'ФНТ РК — Федерация настольного тенниса Республики Казахстан',
    short_name: 'ФНТ РК',
    description: 'Платформа турниров Федерации настольного тенниса Республики Казахстан',
    lang: 'ru',
    start_url: '/',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#18244d',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
