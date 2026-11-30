'use client';

import { useLoad } from '@/shared/lib/useLoad';

import { fetchAccessOptions } from './api';

/** Из чего выбирать в окнах выдачи роли и приглашения (роли, регионы, группы, клубы) — с сервера:
 *  своего списка ролей фронт не держит, иначе он разошёлся бы с правилом выдачи. */
export function useAccessOptions(enabled: boolean) {
  return useLoad(() => (enabled ? fetchAccessOptions() : Promise.resolve(null)), enabled ? 'on' : 'off');
}
