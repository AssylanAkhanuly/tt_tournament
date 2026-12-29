import { describe, expect, it } from 'vitest';

import { allows, conflict, grantsOf, scopeOf } from './rights';

/* Матрица прав ЕЛНТ ✳ (29.12.2026) — по документу «Роли и права доступа — ЕЛНТ». */

const of = (...kinds: string[]) => grantsOf(kinds.map((kind) => ({ kind, scopeId: null })));

describe('league rights', () => {
  it('money and admission are different people', () => {
    expect([allows(of('league_finance'), 'payments', 'edit'), allows(of('league_finance'), 'applications', 'edit')]).toEqual([true, false]);
    expect([allows(of('league_applications'), 'payments', 'edit'), allows(of('league_applications'), 'applications', 'edit')]).toEqual([false, true]);
    expect(allows(of('league_admin'), 'payments', 'edit')).toBe(false);
  });

  it('a division admin acts only in the assigned leagues', () => {
    const g = grantsOf([{ kind: 'league_division_admin', scopeId: 'd1' }, { kind: 'league_division_admin', scopeId: 'd2' }]);
    expect(['d1', 'd2', 'd3'].map((d) => allows(g, 'applications', 'edit', d))).toEqual([true, true, false]);
    expect(allows(g, 'applications', 'view', 'd3')).toBe(false);
    expect(allows(g, 'applications', 'edit', null)).toBe(false);
    expect(scopeOf(g, 'applications')).toEqual(['d1', 'd2']);
    expect(scopeOf(of('league_admin'), 'applications')).toBeNull();
  });

  it('the observer changes nothing and sees no personal data', () => {
    expect([allows(of('league_observer'), 'applications', 'view'), allows(of('league_observer'), 'personal', 'view'), allows(of('league_observer'), 'payments', 'view')]).toEqual([true, false, false]);
  });

  it('rights add up across roles', () => {
    const g = of('league_finance', 'league_tours');
    expect([allows(g, 'payments', 'edit'), allows(g, 'tours', 'edit'), allows(g, 'roles', 'edit')]).toEqual([true, true, false]);
  });

  it('forbidden combinations', () => {
    expect(conflict(['league_observer'], 'league_tours')).toContain('Наблюдатель');
    expect(conflict(['league_tours'], 'league_observer')).toContain('Наблюдатель');
    expect(conflict(['team_owner'], 'league_judge')).toContain('представлять');
    expect(conflict(['league_applications'], 'league_registry')).toBeNull();
    expect(conflict(['league_judge'], 'player')).toBeNull();
  });
});
