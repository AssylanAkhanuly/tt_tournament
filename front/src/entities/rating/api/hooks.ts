'use client';

/* Хуки транспорта: экран зовёт их, а не `fetch`.

   Один общий `useAsync` вместо почти одинаковых хуков — иначе состояние
   «грузится / ошибка / данные» пришлось бы писать в каждом заново, и в одном
   из них оно оказалось бы другим. */

import { useCallback, useEffect, useState } from 'react';

import {
  fetchCandidates,
  fetchCountries, fetchRegions,
  fetchProtocol,
  fetchProtocols,
  fetchRatingCard,
  fetchRatingList,
  type CandidateQuery,
  type RatingListQuery,
} from './client';
import type { ProtocolDetail, RatingCard, RatingList, RatingProfile } from './types';
import { fetchRatingParams } from './calibration';
import { fetchJournal, type JournalQuery } from './journal';
import type { RatingJournalPage, RatingParams } from './types';

export type AsyncState<T> = {
  data: T | null;
  loading: boolean;
  error: string | null;
  reload: () => void;
};

function useAsync<T>(run: () => Promise<T>, deps: unknown[]): AsyncState<T> {
  const [tick, setTick] = useState(0);
  // Ответ помнит, на какой запрос он пришёл: «грузится» — пока последний ответ
  // не на текущий запрос. Состояние в самом эффекте не трогаем, прежние данные
  // видны до прихода новых.
  const [result, setResult] = useState<{ key: string; data: T | null; error: string | null } | null>(null);
  const key = JSON.stringify([deps, tick]);

  useEffect(() => {
    // Ответ на устаревший запрос не перетирает свежий: при быстрой смене
    // фильтров порядок ответов не совпадает с порядком запросов.
    let live = true;
    run()
      .then((data) => {
        if (live) setResult({ key, data, error: null });
      })
      .catch((e: Error) => {
        if (live) setResult((prev) => ({ key, data: prev?.data ?? null, error: e.message }));
      });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return {
    data: result?.data ?? null,
    loading: result?.key !== key,
    error: result?.error ?? null,
    reload: useCallback(() => setTick((t) => t + 1), []),
  };
}

export function useRatingList(query: RatingListQuery): AsyncState<RatingList> {
  const key = JSON.stringify(query);
  return useAsync(() => fetchRatingList(query), [key]);
}

export function useRatingCard(userId: string): AsyncState<RatingCard> {
  return useAsync(() => fetchRatingCard(userId), [userId]);
}

/** Регионы для выбора: список живёт на сервере, экран его не повторяет. */
export function useRegions(): AsyncState<string[]> {
  return useAsync(() => fetchRegions(), []);
}

export function useCountries(): AsyncState<string[]> {
  return useAsync(() => fetchCountries(), []);
}

/** Кандидаты в участники турнира из рейтинга; `rev` — счётчик добавлений:
    добавленный уходит из выдачи. */
export function useCandidates(id: string, query: CandidateQuery, rev = 0): AsyncState<RatingProfile[]> {
  const key = JSON.stringify([query, rev]);
  return useAsync(() => fetchCandidates(id, query), [id, key]);
}

/** Протоколы турниров (п. 10, 13) — только председателю ГСК. */
export function useProtocols() {
  return useAsync(() => fetchProtocols(), []);
}

/** Страница протокола: участники, матчи, причина отказа. */
export function useProtocol(id: string): AsyncState<ProtocolDetail> {
  return useAsync(() => fetchProtocol(id), [id]);
}

/* ── Журнал и калибровка ✳ (восстановлены 03.11.2026) ── */

/** Журнал изменений (п. 20, 22.2) — только председателю ГСК. */
export function useJournal(query: JournalQuery): AsyncState<RatingJournalPage> {
  const key = JSON.stringify(query);
  return useAsync(() => fetchJournal(query), [key]);
}

/** Действующие коэффициенты с происхождением каждого числа. */
export function useRatingParams(): AsyncState<RatingParams> {
  return useAsync(() => fetchRatingParams(), []);
}
