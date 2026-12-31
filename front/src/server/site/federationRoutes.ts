import 'server-only';

import { bannerWire, banners } from './banners';
import { coaches, coachWire } from './coaches';
import { collectionRoutes } from './collectionRoutes';
import { leaderWire, leaders } from './leaders';
import { partnerWire, partners } from './partners';

/* Наборы ручек руководства, партнёров и баннеров ✳ (03.12.2026, SITE.md). Адреса — `app/api/site/<вид>/…`. */

export const leaderRoutes = collectionRoutes(leaders, leaderWire);
export const coachRoutes = collectionRoutes(coaches, coachWire);
export const partnerRoutes = collectionRoutes(partners, partnerWire);
export const bannerRoutes = collectionRoutes(banners, bannerWire);
