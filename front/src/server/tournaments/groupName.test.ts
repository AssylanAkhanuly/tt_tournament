import { expect, it } from 'vitest';

import { groupName } from './bracket';

it('имена групп не повторяются и после двадцать шестой', () => {
  expect([0, 25, 26, 51, 52].map(groupName)).toEqual(['A', 'Z', 'AA', 'AZ', 'BA']);
  expect(new Set(Array.from({ length: 200 }, (_, i) => groupName(i))).size).toBe(200);
});
