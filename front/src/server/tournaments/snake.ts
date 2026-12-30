/** Группа участника номер `i` по силе (с нуля) при `groups` группах: 0 … G−1, G−1 … 0, … (Правила 2026, п. 4.7.2.2). */
export const snakeSeat = (i: number, groups: number) => (Math.floor(i / groups) % 2 === 0 ? i % groups : groups - 1 - (i % groups));
