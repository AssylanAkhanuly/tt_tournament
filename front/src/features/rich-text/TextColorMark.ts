import { Mark } from '@tiptap/core';

import { isTextColor } from '@/shared/lib/textColors';

/* Цвет текста ✳ (12.12.2026): имя цвета в `data-color` (`shared/lib/textColors`). Своё, а не расширение Color из TipTap: то
   пишет `style="color:…"` с любым цветом, а стили из текста новости сервер снимает. */

export const TextColorMark = Mark.create({
  name: 'textColor',
  addAttributes() {
    return { color: { default: null, parseHTML: (el) => el.getAttribute('data-color'), renderHTML: (a) => ({ 'data-color': a.color }) } };
  },
  parseHTML() {
    return [{ tag: 'span[data-color]', getAttrs: (el) => (isTextColor(el.getAttribute('data-color')) ? null : false) }];
  },
  renderHTML({ HTMLAttributes }) {
    return ['span', HTMLAttributes, 0];
  },
});
