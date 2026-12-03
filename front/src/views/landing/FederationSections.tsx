import type { FederationBlock } from '@/server/site/federationBlock';

import { LandingContacts } from './ContactsView';
import { PartnersBand } from './PartnersBand';

/* Блоки главной о федерации ✳ (03.12.2026, «ТЗ новый сайт» §4): официальные партнёры и контактная
   информация. Баннер — `LandingHero` (он первым на странице). Данные — `server/site/federationBlock.ts`. */

export function FederationSections({ data }: { data: FederationBlock }) {
  return (
    <>
      <PartnersBand groups={data.partners} />
      <LandingContacts settings={data.settings} />
    </>
  );
}
