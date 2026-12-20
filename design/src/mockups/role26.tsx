/* Роль 26 · Технический специалист — макеты по флоу. Источник —
   `flows/26-tehnicheskiy-specialist.md`.

   Что макеты обязаны передать: очередь идёт по сроку ожидания; документ стоит
   рядом с данными — их и сверяют; вернуть можно только с замечанием. */

import { useState } from 'react';
import { Check, FileText } from 'lucide-react';
import { Button } from '@heroui/react';
import { ActionBar, AreaInput, DataTable, KV, Panel, Pill, Segmented, WebApp } from '@/shared/kit/app';
import { R26 } from './roles';
import { Board, States, Shot, type ScreenMap } from './shell';
import { Login0_1, LoginPhone0_1 } from './role00';

/* ── Э26.1 · Регистрации ─────────────────────────────────────────── */

const TABS = ['На проверке', 'Нужны исправления', 'Подтверждены', 'Все'];
const ROWS = [
  { nm: 'Ахметов Данияр', born: '14.03.2008', region: 'Карагандинская область', at: '18.12', st: 'На проверке' },
  { nm: 'Ким Алина', born: '02.09.2011', region: 'Алматы', at: '19.12', st: 'На проверке' },
  { nm: 'Оспанов Тимур', born: '27.01.1999', region: 'Астана', at: '17.12', st: 'Нужны исправления' },
  { nm: 'Нурланова Айша', born: '11.06.2005', region: 'Шымкент', at: '16.12', st: 'Подтверждены' },
];

function QueueBody() {
  const [tab, setTab] = useState(TABS[0]);
  return (
    <>
      <div className="mb-3">
        <Segmented items={TABS} value={tab} onPick={setTab} ariaLabel="Состояние" />
      </div>
      <Panel flush>
        <DataTable
          cols={['Спортсмен', 'Дата рождения', 'Регион', 'Подана', 'Состояние']}
          grid="1.6fr 1fr 1.6fr 0.7fr 1.2fr"
          rows={ROWS.filter((r) => tab === 'Все' || r.st === tab).map((r) => ({
            key: r.nm,
            to: 'Э26.2',
            cells: [r.nm, r.born, r.region, r.at, <Pill key="s" t={r.st} color={r.st === 'Подтверждены' ? 'success' : 'warning'} />],
          }))}
        />
      </Panel>
    </>
  );
}

const Queue26_1 = () => (
  <WebApp role={R26} nav="Регистрации" title="Регистрации">
    <QueueBody />
  </WebApp>
);

const Queue26_1States = () => (
  <States>
    <Shot tone="success" title="На проверке никого">
      <Panel>
        <div className="text-sm text-neutral-500">Регистраций нет</div>
      </Panel>
    </Shot>
  </States>
);

/* ── Э26.2 · Карточка регистрации ────────────────────────────────── */

const Card26_2 = () => (
  <WebApp role={R26} nav="Регистрации" title="Ахметов Данияр">
    <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
      <Panel title="Документ">
        <div className="flex h-72 items-center justify-center rounded-lg border border-dashed border-neutral-300 bg-neutral-50 text-neutral-400">
          <FileText size={40} />
        </div>
      </Panel>
      <Panel title="Данные">
        <KV
          items={[
            ['ФИО', 'Ахметов Данияр'],
            ['Дата рождения', '14.03.2008'],
            ['Пол', 'Мужской'],
            ['Регион', 'Карагандинская область'],
            ['Почта', 'player@example.kz'],
          ]}
        />
      </Panel>
    </div>
    <ActionBar>
      <Button variant="secondary">Запросить исправления</Button>
      <Button variant="primary">
        <Check size={14} /> Подтвердить
      </Button>
    </ActionBar>
  </WebApp>
);

const Card26_2States = () => (
  <States>
    <Shot tone="warning" title="Запросить исправления" text="Без замечания не отправить.">
      <AreaInput label="Что исправить" value="Год рождения не совпадает с документом" />
    </Shot>
    <Shot tone="info" title="Данные изменились" text="Спортсмен прислал новые — карточку открывают заново.">
      <Pill t="На проверке" color="warning" />
    </Shot>
  </States>
);

/* ── Карта экранов ───────────────────────────────────────────────── */

export const SCREENS: ScreenMap = {
  'Э0.1': {
    cap: 'Вход',
    view: () => <Login0_1 />,
    alt: () => <LoginPhone0_1 />,
    next: 'первый экран роли',
  },
  'Э26.1': {
    cap: 'Регистрации',
    view: () => (
      <>
        <Queue26_1 />
        <Queue26_1States />
      </>
    ),
    next: 'строка спортсмена',
  },
  'Э26.2': {
    cap: 'Карточка регистрации',
    view: () => (
      <>
        <Card26_2 />
        <Card26_2States />
      </>
    ),
  },
};

export function Role26Board() {
  return <Board role={R26} screens={SCREENS} />;
}
