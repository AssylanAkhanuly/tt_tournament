import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Toasts } from "@/shared/ui/Toasts";
import { ThemeSync } from "@/shared/ui/ThemeSync";
import { I18nRoot } from "@/shared/ui/I18nRoot";
import { THEME_SCRIPT } from "@/shared/lib/theme";
import { Bebas_Neue, Caveat, Inter, Oswald } from "next/font/google";
// Tailwind — собирается PostCSS при сборке (postcss.config.mjs), файла в репозитории нет.
// В нём же базовый сброс и палитра приложения (бывший `globals.css`).
import "@/shared/kit/tailwind.src.css";

// Inter — гарнитура брендбука QTT ✳ (17.11.2026). next/font кладёт файлы в
// сборку (запросов к Google у посетителя нет) и отдаёт имя семейства
// переменной `--font-inter`; её читает `--font` во входе Tailwind.
const inter = Inter({ subsets: ["latin", "cyrillic"], variable: "--font-inter", display: "swap" });
// Узкая «номерная» гарнитура — только для огромной цифры места в карточке
// состава сборной ✳ (22.11.2026): три цифры Inter не помещались в карточку.
const jersey = Bebas_Neue({ subsets: ["latin"], weight: "400", variable: "--font-jersey", display: "swap" });
// Плакатная гарнитура сетки плей-офф ✳ (23.11.2026, как на лендинге Astana 2027):
// фамилии и счёт в `BracketPoster`; с кириллицей, в отличие от Bebas Neue.
const poster = Oswald({ subsets: ["latin", "cyrillic"], weight: ["500", "700"], variable: "--font-poster", display: "swap" });
// Рукописная — слово-акцент первого экрана главной ✳ (16.12.2026, образец «Athletic Website Design for Sports Clubs»).
const script = Caveat({ subsets: ["latin", "cyrillic"], weight: "700", variable: "--font-script", display: "swap" });

/* Метаданные сайта ✳ (14.12.2026, просьба владельца продукта: «значок и метаданные — как следует»). Значки — файлами
   рядом (`icon.svg`, `favicon.ico`, `apple-icon.png`), превью для ссылок — `opengraph-image.png` / `twitter-image.png`,
   манифест — `manifest.ts`. Адрес для абсолютных ссылок превью — из переменных Vercel: на проде — домен прода, на
   превью (`stage`) — адрес ветки, локально — localhost; `NEXT_PUBLIC_SITE_URL` перебивает всё. */
const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ??
  (process.env.VERCEL_ENV === "production" && process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : process.env.VERCEL_BRANCH_URL
      ? `https://${process.env.VERCEL_BRANCH_URL}`
      : process.env.VERCEL_URL
        ? `https://${process.env.VERCEL_URL}`
        : "http://localhost:3001");
const TITLE = "ФНТ РК";
const DESCRIPTION = "Платформа турниров Федерации настольного тенниса Республики Казахстан";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: TITLE,
  description: DESCRIPTION,
  applicationName: TITLE,
  openGraph: { type: "website", locale: "ru_RU", siteName: TITLE, title: TITLE, description: DESCRIPTION },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
  appleWebApp: { title: TITLE, capable: true, statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

/** Цвет полосы браузера на телефоне — тёмно-синий бренда. */
export const viewport: Viewport = { themeColor: "#18244d" };

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    // `data-app` — к нему привязаны сброс и палитра в `tailwind.src.css`: тот
    // же файл грузит Storybook, и там они действовать не должны.
    // `suppressHydrationWarning` — класс `dark` ставит скрипт темы до гидратации (`shared/lib/theme.ts`).
    <html lang="ru" data-app="" className={inter.variable + " " + jersey.variable + " " + poster.variable + " " + script.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      {/* Одна граница Suspense на все страницы ✳ (27.11.2026): клиентские экраны
          читают адрес (`useSearchParams`), и без границы `next build` падает на
          пререндере («should be wrapped in a suspense boundary») — так падали
          сборки Vercel с ff28bd3. Экраны всё равно рисуются в браузере. */}
      <body>
        <Suspense>{children}</Suspense>
        <Toasts />
        <ThemeSync />
        <I18nRoot />
      </body>
    </html>
  );
}
