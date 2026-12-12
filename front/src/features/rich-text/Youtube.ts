import { mergeAttributes, Node } from '@tiptap/core';

import { parseYoutubeId, youtubeEmbedUrl } from '@/shared/lib/siteMedia';

/* Ролик YouTube в тексте ✳ (12.12.2026): в HTML — `iframe` с адресом `youtube-nocookie.com/embed/<id>`, единственный
   `iframe`, который пропускает очистка сервера (`server/site/html.ts`). Узел цельный: выделяется, переносится и
   удаляется как одна вещь. Своё, а не расширение TipTap: то оборачивает `iframe` в `div`, который очистка снимает. */

export const Youtube = Node.create({
  name: 'youtube',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes() {
    return { id: { default: null, rendered: false } };
  },
  parseHTML() {
    return [
      {
        tag: 'iframe[src]',
        getAttrs: (el) => {
          const id = parseYoutubeId(el.getAttribute('src') ?? '');
          return id ? { id } : false;
        },
      },
    ];
  },
  renderHTML({ node, HTMLAttributes }) {
    return ['iframe', mergeAttributes(HTMLAttributes, { src: youtubeEmbedUrl(String(node.attrs.id)), title: 'Видео', loading: 'lazy', allowfullscreen: 'true' })];
  },
});
