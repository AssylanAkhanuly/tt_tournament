import 'server-only';

import { and, asc, desc, eq, ilike, isNull, notInArray, or, sql } from 'drizzle-orm';

import type { Exec } from '../db/client';
import { ratingRatingprofile as profiles, siteDocument, siteLeader, siteNews, sitePartner, tournamentsTournament as tournaments, usersUser as users } from '../db/schema';
import { localDateOf } from '../http/drf';
import * as engine from '../rating/engine';
import { fio } from '../rating/routes';
import { latestOf, overlay, type Snapshot } from '../tournaments/publication';
import { imageUrl } from './collection';
import { CATEGORY_LABEL, type PartnerCategory } from './partners';

/* Поиск по сайту ✳ (03.12.2026, «ТЗ новый сайт» §7 «реализация поисковой системы»; SITE.md). Один запрос — по
   всему, что гость и так видит на сайте, и только по этому:
   - новости — опубликованные русские (как лента `/news`), по заголовку и анонсу;
   - документы — опубликованные, по названию;
   - соревнования — опубликованные, по **опубликованной** версии (как главная и страница соревнования: правка,
     которую ещё не опубликовали, не находится), по названию и городу;
   - спортсмены — строки рейтинг-листа с тем же отбором, что у публичного листа (без удалённых, «неактивных»,
     «аннулированных»), по ФИО;
   - руководство и партнёры — опубликованные.
   Группы идут в этом порядке, в каждой не больше `PER_GROUP` строк (значение наше). Запрос короче двух знаков не
   ищется: по одной букве нашлось бы всё. Поиск — подстрокой без учёта регистра (`ilike`), без морфологии. */

export const PER_GROUP = 10;
export const MIN_QUERY = 2;

export type SearchHit = { id: string; title: string; href: string; meta: string; image?: string | null };
/** `more` — где искать дальше, когда группа упёрлась в предел (у новостей — лента с тем же запросом). */
export type SearchGroup = { key: 'news' | 'documents' | 'competitions' | 'athletes' | 'leaders' | 'partners'; label: string; hits: SearchHit[]; more?: string };

const like = (q: string) => `%${q.replace(/[\\%_]/g, (c) => '\\' + c)}%`;
const ddmmyyyy = (iso: string | null) => (iso ? iso.split('-').reverse().join('.') : '');

/** Адрес файла документа: загруженный — из хранилища, перенесённый — адрес старого сайта. */
const fileHref = (file: string) => (/^https?:\/\//.test(file) ? file : `/media/${file}`);

export async function siteSearch(x: Exec, raw: string): Promise<SearchGroup[]> {
  const q = raw.trim().slice(0, 200);
  if (q.length < MIN_QUERY) return [];
  const p = like(q);

  const [news, documents, athletes, leaders, partners, competitions] = await Promise.all([
    x.select().from(siteNews).where(and(eq(siteNews.isPublished, true), eq(siteNews.lang, 'ru'), or(ilike(siteNews.title, p), ilike(siteNews.lead, p))))
      .orderBy(desc(siteNews.publishedOn), desc(siteNews.createdAt)).limit(PER_GROUP),
    x.select().from(siteDocument).where(and(eq(siteDocument.isPublished, true), ilike(siteDocument.title, p)))
      .orderBy(desc(siteDocument.publishedOn), desc(siteDocument.createdAt)).limit(PER_GROUP),
    x.select({ p: profiles, name: users.name }).from(profiles).innerJoin(users, eq(users.id, profiles.userId))
      .where(and(isNull(profiles.removedAt), notInArray(profiles.status, [engine.STATUS_INACTIVE, engine.STATUS_VOID]), ilike(users.name, p)))
      .orderBy(desc(profiles.value), asc(users.name), asc(profiles.id)).limit(PER_GROUP),
    x.select().from(siteLeader).where(and(eq(siteLeader.isPublished, true), or(ilike(siteLeader.lastName, p), ilike(siteLeader.firstName, p), ilike(siteLeader.position, p))))
      .orderBy(asc(siteLeader.sort)).limit(PER_GROUP),
    x.select().from(sitePartner).where(and(eq(sitePartner.isPublished, true), or(ilike(sitePartner.name, p), ilike(sitePartner.description, p))))
      .orderBy(asc(sitePartner.sort)).limit(PER_GROUP),
    publishedCompetitions(x, q),
  ]);

  const groups: SearchGroup[] = [
    {
      key: 'news', label: 'Новости',
      hits: news.map((n) => ({ id: n.id, title: n.title, href: `/news/${n.slug}`, meta: ddmmyyyy(n.publishedOn), image: imageUrl(n.cover) })),
      more: news.length === PER_GROUP ? `/news?q=${encodeURIComponent(q)}` : undefined,
    },
    {
      key: 'documents', label: 'Документы',
      hits: documents.filter((d) => d.file).map((d) => ({ id: d.id, title: d.title, href: fileHref(d.file), meta: ddmmyyyy(d.publishedOn) })),
    },
    { key: 'competitions', label: 'Соревнования', hits: competitions },
    {
      key: 'athletes', label: 'Спортсмены',
      hits: athletes.map(({ p: a, name }) => ({ id: a.userId, title: fio(name), href: `/rating/${a.userId}`, meta: [a.birthYear, a.region].filter(Boolean).join(' · ') })),
    },
    {
      key: 'leaders', label: 'Руководство',
      hits: leaders.map((l) => ({ id: l.id, title: [l.lastName, l.firstName].filter(Boolean).join(' '), href: '/federation', meta: l.position, image: imageUrl(l.photo) })),
    },
    {
      key: 'partners', label: 'Партнёры',
      hits: partners.map((r) => ({ id: r.id, title: r.name, href: '/partners', meta: CATEGORY_LABEL[r.category as PartnerCategory] ?? '', image: imageUrl(r.logo) })),
    },
  ];
  return groups.filter((g) => g.hits.length);
}

/** Соревнования по опубликованной версии: черновиков нет, неопубликованная правка не видна. Турниров — сотни, а не
 *  миллионы, поэтому сверка с публикацией — в памяти, как у главной (`sportBlock.ts`). */
async function publishedCompetitions(x: Exec, q: string): Promise<SearchHit[]> {
  const all = await x.select().from(tournaments).orderBy(sql`${tournaments.startsAt} desc nulls last`, asc(tournaments.name));
  const published = await latestOf(x, all.map((t) => t.id));
  const needle = q.toLocaleLowerCase('ru');
  return all.flatMap((t) => {
    const pub = published.get(t.id);
    if (!pub) return [];
    const v = overlay(t, pub.data as Snapshot);
    const hay = `${v.name} ${v.city}`.toLocaleLowerCase('ru');
    if (!hay.includes(needle)) return [];
    return [{ id: v.id, title: v.name, href: `/competitions/${v.id}`, meta: [ddmmyyyy(localDateOf(v.startsAt)), v.city].filter(Boolean).join(' · ') }];
  }).slice(0, PER_GROUP);
}
