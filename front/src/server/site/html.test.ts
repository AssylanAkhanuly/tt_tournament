import { describe, expect, it } from 'vitest';

import { excerpt, htmlToText, sanitizeHtml, textToHtml } from './html';

/* Очистка текста новости ✳ (30.11.2026, html.ts). */

describe('sanitizeHtml', () => {
  it('drops scripts, handlers and foreign tags but keeps their text', () => {
    const out = sanitizeHtml('<p onclick="x()">Привет <script>alert(1)</script><o:p>мир</o:p></p><iframe src="https://e.vil"></iframe>');
    expect(out).toBe('<p>Привет мир</p>');
  });

  it('keeps only safe links and makes old-site paths absolute', () => {
    const out = sanitizeHtml('<a href="javascript:alert(1)">x</a> <a href="/ru/news/a" style="color:red">y</a> <img src="/images/1.jpg" alt="Финал" width="5">', {
      origin: 'https://ttfrk.kz',
    });
    expect(out).toBe('<a>x</a> <a href="https://ttfrk.kz/ru/news/a" rel="noopener noreferrer nofollow">y</a> <img src="https://ttfrk.kz/images/1.jpg" alt="Финал" loading="lazy">');
  });

  it('keeps a YouTube video in our own form and drops every other iframe', () => {
    const ours = '<iframe src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ" title="Видео" loading="lazy" allow="encrypted-media; picture-in-picture" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>';
    const out = sanitizeHtml('<p>До</p><iframe onload="x()" src="https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=5"></iframe><iframe src="https://youtube.com.evil.kz/embed/dQw4w9WgXcQ"></iframe><p>После</p>');
    expect(out).toBe(`<p>До</p>${ours}<p>После</p>`);
    // Уже очищенный текст очистка не меняет.
    expect(sanitizeHtml(out)).toBe(out);
    // Подделать метку ролика из текста нельзя.
    expect(sanitizeHtml('<p>\u0000dQw4w9WgXcQ\u0000</p>')).toBe('<p>dQw4w9WgXcQ</p>');
  });

  it('removes images it cannot place without an origin', () => {
    expect(sanitizeHtml('<p>a<img src="/images/1.jpg">b</p>')).toBe('<p>ab</p>');
  });

  it('escapes stray angle brackets and attribute quotes', () => {
    expect(sanitizeHtml('a < b > c & d')).toBe('a &lt; b &gt; c &amp; d');
    expect(sanitizeHtml('<img src="https://x.kz/a.jpg" alt="&quot;><b>">')).toBe('<img src="https://x.kz/a.jpg" alt="&quot;&gt;&lt;b&gt;" loading="lazy">');
  });

  it('strips MS Office conditional comments and empty paragraphs', () => {
    expect(sanitizeHtml('<!--[if gte mso 9]><xml>x</xml><![endif]--><p>&nbsp;</p><h1>Итоги</h1>')).toBe('<h2>Итоги</h2>');
  });
});

describe('plain text', () => {
  it('textToHtml makes paragraphs and escapes markup', () => {
    expect(textToHtml('Первый <b>абзац</b>\nстрока\n\n\nВторой & последний')).toBe('<p>Первый &lt;b&gt;абзац&lt;/b&gt;<br>строка</p>\n<p>Второй &amp; последний</p>');
  });

  it('htmlToText round-trips paragraphs and decodes entities', () => {
    expect(htmlToText('<p>Кубок&nbsp;&laquo;Алматы&raquo;</p><p>Итоги<br>дня</p>')).toBe('Кубок «Алматы»\n\nИтоги\nдня');
    expect(htmlToText(textToHtml('А\n\nБ'))).toBe('А\n\nБ');
  });

  it('excerpt cuts on a word boundary', () => {
    const text = '<p>' + 'слово '.repeat(60) + '</p>';
    const out = excerpt(text, 40);
    expect(out.endsWith('…')).toBe(true);
    expect(out.length).toBeLessThanOrEqual(41);
    expect(out).not.toMatch(/сло…$/);
  });
});

describe('text color', () => {
  it('keeps only a palette name; any other span goes, its text stays, tags stay balanced', () => {
    expect(sanitizeHtml('<p><span data-color="coral" style="position:fixed" onclick="x()">Раз</span> два</p>')).toBe('<p><span data-color="coral">Раз</span> два</p>');
    expect(sanitizeHtml('<p><span style="color:red">Раз</span> <span data-color="url(x)">два</span></p>')).toBe('<p>Раз два</p>');
    expect(sanitizeHtml('<p><span data-color="blue"><span lang="kk">Раз</span> два</span></p>')).toBe('<p><span data-color="blue">Раз два</span></p>');
    expect(sanitizeHtml('<span data-color="teal">Раз')).toBe('<span data-color="teal">Раз</span>');
  });
});
