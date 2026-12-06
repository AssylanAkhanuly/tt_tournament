import { describe, expect, it } from 'vitest';

import { serverOf } from './ScoreStage';

/* Подача на табло судьи стола ✳ (23.11.2026): правила ITTF — подача переходит
   каждые два очка, с 10 : 10 — каждое очко; первая подача партии чередуется. */

describe('serverOf', () => {
  it('serve changes every two points', () => {
    expect(serverOf(0, 0, [0, 0])).toBe(0);
    expect(serverOf(0, 0, [1, 0])).toBe(0);
    expect(serverOf(0, 0, [1, 1])).toBe(1);
    expect(serverOf(0, 0, [2, 1])).toBe(1);
    expect(serverOf(0, 0, [2, 2])).toBe(0);
  });

  it('first server alternates by game', () => {
    expect(serverOf(0, 1, [0, 0])).toBe(1);
    expect(serverOf(0, 2, [0, 0])).toBe(0);
    expect(serverOf(1, 1, [0, 0])).toBe(0);
  });

  it('from 10 : 10 the serve changes every point', () => {
    // 20 очков — десять переходов, подаёт тот же, кто начинал партию
    expect(serverOf(0, 0, [10, 10])).toBe(0);
    expect(serverOf(0, 0, [11, 10])).toBe(1);
    expect(serverOf(0, 0, [11, 11])).toBe(0);
    expect(serverOf(0, 0, [12, 11])).toBe(1);
  });
});
