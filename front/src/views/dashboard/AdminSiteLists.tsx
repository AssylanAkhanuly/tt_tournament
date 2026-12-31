'use client';

/* Руководство, партнёры и баннеры в кабинете ✳ (03.12.2026, SITE.md): описания видов для общего экрана списка
   (`AdminSiteCollection`). Поля — те, что сервер принимает (`server/site/{leaders,partners,banners}.ts`). */

import { collectionApi, PARTNER_CATEGORY_LABEL, type ContentItem } from '@/entities/site-federation';

import { AdminSiteCollectionView, type CollectionConfig } from './AdminSiteCollection';

const str = (v: unknown) => (typeof v === 'string' ? v : '');
const CATEGORY_ORDER = ['general', 'official', 'sponsor', 'media', 'organizational', 'cooperation'];

const LEADERS: CollectionConfig = {
  api: collectionApi('leaders'),
  active: 'Руководство',
  testId: 'leader',
  noun: 'Карточка',
  newTitle: 'Новая карточка',
  deleteQuestion: 'Удалить карточку?',
  empty: 'Карточек нет',
  fields: [
    { key: 'last_name', label: 'Фамилия', kind: 'text', max: 100 },
    { key: 'first_name', label: 'Имя и отчество', kind: 'text', max: 150 },
    { key: 'position', label: 'Должность', kind: 'text', max: 200 },
    { key: 'bio', label: 'Краткая биография', kind: 'textarea', rows: 6, max: 2000 },
  ],
  title: (i: ContentItem) => [str(i.last_name), str(i.first_name)].filter(Boolean).join(' '),
  subtitle: (i) => str(i.position),
  imageLabel: 'Фото',
  imageShape: 'portrait',
  siteHref: '/federation',
};

/** Тренеры сайта ✳ (31.12.2026, SITE.md «Тренеры»). */
const COACHES: CollectionConfig = {
  api: collectionApi('coaches'),
  active: 'Тренеры',
  testId: 'coach',
  noun: 'Карточка',
  newTitle: 'Новый тренер',
  deleteQuestion: 'Удалить карточку?',
  empty: 'Тренеров нет',
  fields: [
    { key: 'last_name', label: 'Фамилия', kind: 'text', max: 100 },
    { key: 'first_name', label: 'Имя и отчество', kind: 'text', max: 150 },
    { key: 'position', label: 'Должность', kind: 'text', max: 200 },
  ],
  title: (i) => [str(i.last_name), str(i.first_name)].filter(Boolean).join(' '),
  subtitle: (i) => str(i.position),
  imageLabel: 'Фото',
  imageShape: 'portrait',
  siteHref: '/coaches',
};

const PARTNERS: CollectionConfig = {
  api: collectionApi('partners'),
  active: 'Партнёры',
  testId: 'partner',
  noun: 'Партнёр',
  newTitle: 'Новый партнёр',
  deleteQuestion: 'Удалить партнёра?',
  empty: 'Партнёров нет',
  fields: [
    { key: 'name', label: 'Название', kind: 'text', max: 200 },
    { key: 'category', label: 'Категория', kind: 'select', options: CATEGORY_ORDER.map((id) => ({ id, label: PARTNER_CATEGORY_LABEL[id] })) },
    { key: 'url', label: 'Официальный сайт', kind: 'text', max: 500, placeholder: 'https://' },
    { key: 'description', label: 'Описание', kind: 'textarea', rows: 4, max: 1000 },
  ],
  defaults: { category: 'official' },
  title: (i) => str(i.name),
  subtitle: (i) => PARTNER_CATEGORY_LABEL[str(i.category)] ?? '',
  imageLabel: 'Логотип',
  imageShape: 'logo',
  siteHref: '/partners',
  sortKey: (i) => CATEGORY_ORDER.indexOf(str(i.category)),
};

const BANNERS: CollectionConfig = {
  api: collectionApi('banners'),
  active: 'Баннер',
  testId: 'banner',
  noun: 'Баннер',
  newTitle: 'Новый баннер',
  deleteQuestion: 'Удалить баннер?',
  empty: 'Баннеров нет',
  fields: [
    { key: 'title', label: 'Заголовок', kind: 'text', max: 300 },
    { key: 'description', label: 'Описание', kind: 'textarea', rows: 3, max: 1000 },
    { key: 'link_url', label: 'Ссылка', kind: 'text', max: 500, placeholder: '/competitions или https://' },
    { key: 'link_label', label: 'Подпись ссылки', kind: 'text', max: 100, placeholder: 'Подробнее' },
    { key: 'video_url', label: 'Видео', kind: 'text', max: 500, placeholder: 'YouTube или https://….mp4' },
  ],
  title: (i) => str(i.title),
  subtitle: (i) => str(i.link_url),
  imageLabel: 'Изображение',
  imageShape: 'wide',
  siteHref: '/',
};

export const AdminLeadersView = () => <AdminSiteCollectionView config={LEADERS} />;
export const AdminCoachesView = () => <AdminSiteCollectionView config={COACHES} />;
export const AdminPartnersView = () => <AdminSiteCollectionView config={PARTNERS} />;
export const AdminBannersView = () => <AdminSiteCollectionView config={BANNERS} />;
