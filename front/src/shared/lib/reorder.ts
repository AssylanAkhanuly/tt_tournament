/** Новый порядок части списка ✳ 28.12.2026: `moved` занимают те же места, что занимали в `all`, остальные не двигаются.
 *  Поэтому перестановка внутри отбора (папка, год) не трогает документы, которых в нём не видно. */
export function placeInOrder(all: string[], moved: string[]): string[] {
  const own = new Set(moved);
  let next = 0;
  return all.map((id) => (own.has(id) ? moved[next++] : id));
}
