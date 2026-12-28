/* Сгенерировано: npm run gen:flows (источник — data/role27.ts).
   Руками не правим — правим данные роли и её макеты, затем: npm run gen:flows. */

import { Paired } from './paired';
import { FlowMap } from './map';
import { role27 } from './data/role27';
import { Role27Board, SCREENS } from '../mockups/role27';

export default {
  title: 'Флоу/27 · Технический админ',
  parameters: { layout: 'fullscreen' },
  globals: { theme: 'daylight-fnt' },
};

/* Парный вид первым: под каждым узлом маршрута стоит его макет — требование и
   картинка читаются вместе, а не в двух разных разделах дерева. */
export const Nodes = {
  name: 'Узлы и макеты · 3 экрана',
  render: () => (
    <Paired flow={role27}>
      <Role27Board />
    </Paired>
  ),
};

/* Карта: граф маршрута и макет выбранного экрана рядом. */
export const Route = {
  name: 'Карта · 3 экрана',
  render: () => <FlowMap flow={role27} screens={SCREENS} />,
};
