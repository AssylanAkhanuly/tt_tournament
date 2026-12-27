import 'server-only';

import { headers } from 'next/headers';
import { cache } from 'react';

import { authenticate } from './session';

/** Запрос страницы — для кода ручек, которому нужен `Request` (куки, адреса снимков). */
export async function pageRequest(path = '/'): Promise<Request> {
  const h = await headers();
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? 'localhost';
  return new Request(`${h.get('x-forwarded-proto') ?? 'http'}://${host}${path}`, { headers: { cookie: h.get('cookie') ?? '' } });
}

/** Кто открыл страницу; гость — `null`. Один раз на запрос: спрашивают и рамка, и сама страница. */
export const pageUser = cache(async () => {
  const auth = await authenticate(await pageRequest());
  return 'failure' in auth ? null : auth.user;
});
