'use client';

/* Аналитика спортсмена ✳ (30.11.2026, flows/14 Э14.6; RATING.md «Аналитика спортсмена») — транспорт.
   Сводки считает сервер (`GET /api/rating/<id>/analytics/?season=`): экран ничего не складывает, поэтому
   числа в блоках сходятся. Изменения рейтинга приходят строками — разбираем здесь, на границе. */

import { useCallback, useEffect, useState } from 'react';

import { n, request } from './http';

export type WinLoss = { wins: number; losses: number };
export type AnalyticsBand = WinLoss & { key: string; label: string };
/** Остальные участники турнира ✳ (13.12.2026): сколько их и первые четыре — для группы аватаров. */
export type TournamentField = { count: number; people: { id: string; name: string; avatar: string | null; sex: string | null }[] };
export type AnalyticsTournament = WinLoss & { id: string; name: string; date: string; delta: number; after: number; field: TournamentField };

export type PlayerAnalytics = {
  rating: number;
  /** Сезоны с матчами, новые первыми; сезон — календарный год. */
  seasons: number[];
  season: number | null;
  totals: WinLoss & { matches: number; tournaments: number; delta: number };
  months: (WinLoss & { month: string })[];
  bands: AnalyticsBand[];
  form: { last: ('W' | 'L')[]; streak: { kind: 'W' | 'L'; length: number } | null };
  tournaments: AnalyticsTournament[];
};

type Raw = Omit<PlayerAnalytics, 'rating' | 'totals' | 'tournaments'> & {
  rating: string;
  totals: WinLoss & { matches: number; tournaments: number; delta: string };
  tournaments: (Omit<AnalyticsTournament, 'delta' | 'after'> & { delta: string; after: string })[];
};

export async function fetchAnalytics(userId: string, season: number | null): Promise<PlayerAnalytics> {
  const r = await request<Raw>(`/${userId}/analytics/${season ? `?season=${season}` : ''}`);
  return {
    ...r,
    rating: n(r.rating),
    totals: { ...r.totals, delta: n(r.totals.delta) },
    tournaments: r.tournaments.map((t) => ({ ...t, delta: n(t.delta), after: n(t.after), field: t.field ?? { count: 0, people: [] } })),
  };
}

export function useAnalytics(userId: string, season: number | null) {
  const key = userId + '#' + season;
  const [state, setState] = useState<{ key: string; data: PlayerAnalytics | null; error: string | null } | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    fetchAnalytics(userId, season)
      .then((data) => live && setState({ key, data, error: null }))
      .catch((e: Error) => live && setState((prev) => ({ key, data: prev?.data ?? null, error: e.message })));
    return () => {
      live = false;
    };
  }, [userId, season, key, tick]);
  return {
    data: state?.data ?? null,
    error: state?.error ?? null,
    loading: state?.key !== key,
    reload: useCallback(() => setTick((t) => t + 1), []),
  };
}
