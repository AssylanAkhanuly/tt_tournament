/* Разметка текста «Истории» ✳ (31.12.2026, SITE.md «История»): администратор пишет обычный текст, абзацы — через пустую строку.
   `# ` — строка под заголовком страницы, `## ` — раздел, `### ` — пункт раздела (ценность), `### 1952 — Название` — год хронологии,
   строки `1. …` подряд — список. HTML не разбирается: вставить чужую разметку на страницу нельзя. */

export type HistoryItem = { year: string | null; title: string; body: string[] };
export type HistorySection = { title: string | null; body: string[]; list: string[]; items: HistoryItem[] };

export function parseHistory(text: string): { tagline: string; sections: HistorySection[] } {
  let tagline = '';
  const sections: HistorySection[] = [];
  const section = (title: string | null) => (sections.push({ title, body: [], list: [], items: [] }), sections.at(-1)!);
  for (const block of text.replace(/\r/g, '').split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean)) {
    if (block.startsWith('### ')) {
      const [, year, title] = /^### (?:(\d{4})\s*[—–-]\s*)?([\s\S]*)$/.exec(block)!;
      (sections.at(-1) ?? section(null)).items.push({ year: year ?? null, title, body: [] });
    } else if (block.startsWith('## ')) section(block.slice(3));
    else if (block.startsWith('# ')) tagline = block.slice(2);
    else {
      const s = sections.at(-1) ?? section(null);
      const lines = block.split('\n').map((l) => l.trim());
      if (lines.every((l) => /^\d+[.)]\s/.test(l))) s.list.push(...lines.map((l) => l.replace(/^\d+[.)]\s+/, '')));
      else (s.items.at(-1) ?? s).body.push(block);
    }
  }
  return { tagline, sections };
}
