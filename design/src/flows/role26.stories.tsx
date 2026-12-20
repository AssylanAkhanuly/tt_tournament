/* Сгенерировано: npm run gen:flows (источник — data/role26.ts).
   Руками не правим — правим данные роли и её макеты, затем: npm run gen:flows. */

import { Paired } from './paired';
import { FlowMap } from './map';
import { role26 } from './data/role26';
import { Role26Board, SCREENS } from '../mockups/role26';

export default {
  title: 'Флоу/26 · Технический специалист',
  parameters: { layout: 'fullscreen' },
  globals: { theme: 'daylight-fnt' },
};

/* Парный вид первым: под каждым узлом маршрута стоит его макет — требование и
   картинка читаются вместе, а не в двух разных разделах дерева. */
export const Nodes = {
  name: 'Узлы и макеты · 3 экрана',
  render: () => (
    <Paired flow={role26}>
      <Role26Board />
    </Paired>
  ),
};

/* Карта: граф маршрута и макет выбранного экрана рядом. */
export const Route = {
  name: 'Карта · 3 экрана',
  render: () => <FlowMap flow={role26} screens={SCREENS} />,
};
