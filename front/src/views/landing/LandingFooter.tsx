import { ArrowUpRight } from 'lucide-react';
import Link from 'next/link';

import { Brand } from '@/shared/kit/brand';

import { SECTIONS } from './LandingHeader';

/* Подвал: знак, разделы, соцсети. Ссылки на соцсети — те же, что в подвале нынешнего сайта ttfrk.kz
   (Facebook, Instagram). Адреса, телефона и почты нет: актуальных федерация не присылала (SITE.md). */

const SOCIAL = [
  { label: 'Facebook', href: 'https://www.facebook.com/TTFRK' },
  { label: 'Instagram', href: 'https://www.instagram.com/ttfrk/' },
] as const;

export function LandingFooter() {
  return (
    <footer className="bg-brand-950 text-white" data-testid="site-footer">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 md:grid-cols-[1.5fr_1fr_1fr] md:px-8">
        <div className="flex flex-col gap-4">
          <Brand inverse size="md" />
          <p className="max-w-sm text-sm text-white/60">Федерация настольного тенниса Республики Казахстан</p>
        </div>
        <nav aria-label="Разделы сайта" className="flex flex-col gap-3 text-sm">
          {SECTIONS.map((s) => (
            <a key={s.id} href={`#${s.id}`} className="text-white/70 hover:text-white">{s.label}</a>
          ))}
          <Link href="/rating" className="text-white/70 hover:text-white">Рейтинг-лист</Link>
        </nav>
        <ul className="list-none p-0 flex flex-col gap-3 text-sm">
          {SOCIAL.map((s) => (
            <li key={s.label}>
              <a href={s.href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-white/70 hover:text-white" data-testid={`social-${s.label.toLowerCase()}`}>
                {s.label} <ArrowUpRight className="size-3.5" aria-hidden />
              </a>
            </li>
          ))}
        </ul>
      </div>
      <div className="border-t border-white/10">
        <p className="mx-auto max-w-7xl px-4 py-5 text-xs text-white/40 md:px-8">© {new Date().getFullYear()} ФНТ РК</p>
      </div>
    </footer>
  );
}
