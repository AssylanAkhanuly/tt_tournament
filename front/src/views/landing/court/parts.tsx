/* Общее двух вариантов главной (`/preview/1`, `/preview/2`) ✳ 20.12.2026. */

import type { LandingData } from '@/server/site/landing';
import type { PartnerGroup } from '@/server/site/partners';
import type { SiteSettings } from '@/server/site/settings';
import { assetUrl } from '@/shared/kit/asset';
import logoInverse from '@/shared/kit/brand/qtt-logo-inverse.svg';
import { hallPhoto } from '@/shared/lib/hallPhoto';
import logo from '@/shared/kit/brand/qtt-logo.svg';

import { dateRange } from '../format';

export type DesignProps = { data: LandingData; partners: PartnerGroup[]; settings: SiteSettings };

export const LOGO = assetUrl(logo);
export const LOGO_INVERSE = assetUrl(logoInverse);
export const IMG = '/landing/copy';

/** «19–20 декабря» — без года. */
export const days = (start: string | null, end: string | null) => dateRange(start, end).replace(/ \d{4}/g, '');
export const coverOf = (id: string, cover: string | null) => cover ?? hallPhoto(id);

export function PartnerRow({ partners, tone = 'rounded-2xl bg-white' }: { partners: PartnerGroup[]; tone?: string }) {
  const list = partners.flatMap((g) => g.partners).filter((p) => p.logo);
  if (!list.length) return null;
  return (
    <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:gap-3 lg:grid-cols-7" data-testid="preview-partners">
      {list.map((p) => (
        <a key={p.id} href={p.url || '/partners'} target={p.url ? '_blank' : undefined} rel="noopener noreferrer" title={p.name} className={`flex h-20 items-center justify-center px-4 ${tone}`}>
          {/* eslint-disable-next-line @next/next/no-img-element -- логотип партнёра */}
          <img src={p.logo!} alt={p.name} loading="lazy" className="max-h-10 max-w-full object-contain" />
        </a>
      ))}
    </div>
  );
}
