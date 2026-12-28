/* Роль 27 · Технический админ — макеты по флоу. Источник —
   `flows/27-tehnicheskiy-admin.md`. Экраны те же, что у администратора
   федерации; макет передаёт, что в меню остались только разделы сайта. */

import { GripVertical, Plus } from 'lucide-react';
import { Button } from '@heroui/react';
import { DataTable, Panel, Pill, WebApp } from '@/shared/kit/app';
import { R27 } from './roles';
import { Board, States, Shot, type ScreenMap } from './shell';
import { Login0_1, LoginPhone0_1 } from './role00';

const state = (published: boolean) => <Pill key="s" t={published ? 'Опубликовано' : 'Черновик'} color={published ? 'success' : 'warning'} />;

const Empty = ({ title, text }: { title: string; text: string }) => (
  <States>
    <Shot tone="info" title={title}>
      <Panel>
        <div className="text-sm text-neutral-500">{text}</div>
      </Panel>
    </Shot>
  </States>
);

/* ── Э27.1 · Новости ─────────────────────────────────────────────── */

const News27_1 = () => (
  <WebApp role={R27} nav="Новости" title="Новости">
    <div className="mb-3 flex justify-end">
      <Button variant="primary">
        <Plus size={14} /> Новость
      </Button>
    </div>
    <Panel flush>
      <DataTable
        cols={['Новость', 'Дата', 'Состояние']}
        grid="2.4fr 0.8fr 1fr"
        rows={[
          { key: '1', to: 'Э27.2', cells: ['Итоги чемпионата Казахстана', '21.12.2026', state(true)] },
          { key: '2', to: 'Э27.2', cells: ['Сбор национальной команды', '26.12.2026', state(false)] },
        ]}
      />
    </Panel>
  </WebApp>
);

/* ── Э27.2 · Контент сайта ───────────────────────────────────────── */

const Content27_2 = () => (
  <WebApp role={R27} nav="Документы" title="Документы">
    <Panel flush>
      <DataTable
        cols={['', 'Документ', 'Состояние']}
        grid="40px 2.4fr 1fr"
        rows={[
          { key: '1', cells: [<GripVertical key="g" size={16} />, 'Устав федерации', state(true)] },
          { key: '2', cells: [<GripVertical key="g" size={16} />, 'Положение о рейтинге', state(true)] },
          { key: '3', cells: [<GripVertical key="g" size={16} />, 'Календарь на 2027 год', state(false)] },
        ]}
      />
    </Panel>
  </WebApp>
);

/* ── Карта экранов ───────────────────────────────────────────────── */

export const SCREENS: ScreenMap = {
  'Э0.1': {
    cap: 'Вход',
    view: () => <Login0_1 />,
    alt: () => <LoginPhone0_1 />,
    next: 'первый экран роли',
  },
  'Э27.1': {
    cap: 'Новости',
    view: () => (
      <>
        <News27_1 />
        <Empty title="Новостей нет" text="Новостей пока нет" />
      </>
    ),
    next: 'пункт меню',
  },
  'Э27.2': {
    cap: 'Контент сайта',
    view: () => (
      <>
        <Content27_2 />
        <Empty title="Раздел пуст" text="Документов пока нет" />
      </>
    ),
  },
};

export function Role27Board() {
  return <Board role={R27} screens={SCREENS} />;
}
