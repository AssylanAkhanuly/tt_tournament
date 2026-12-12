/* Сменить отбор в адресе без перехода ✳ (12.12.2026). Для экранов, которые читают адрес сами (`useSearchParams`): сервер им
   не нужен. `router.replace(path)` здесь не годится: на собранном сайте страница, открытая сразу с отбором
   (`/dashboard/log?person=…`), при снятии последнего параметра оставалась на прежнем адресе — Next 16.2 берёт его из
   кеша заранее отрисованной страницы (в `next dev` этого не видно). История App Router `replaceState` понимает. */
export function replaceQuery(path: string, query = '') {
  window.history.replaceState(null, '', path + (query ? '?' + query.replace(/^\?/, '') : ''));
}
