'use client';

/* Страна и город команды ✳ (29.12.2026, просьба владельца продукта): страна — из списка Лиги. Город Казахстана — с поиском из
   справочника городов, того же, что у турниров (республиканского значения первыми); зарубежного справочника нет — город пишут.
   Другая страна — город заново. Отдаёт два поля без обёртки: раскладку выбирает форма. */

import { Input, Label, TextField } from '@heroui/react';

import { fetchLeagueAccess, HOME_COUNTRY, useLoad } from '@/entities/league';
import { usePlaces } from '@/entities/tournament';
import { Picker } from '@/shared/ui/Picker';

export type Place = { country: string; city: string };

function CitySelect({ value, onChange, testId }: { value: string; onChange: (city: string) => void; testId: string }) {
  const places = usePlaces();
  const main = (places.data ?? []).filter((p) => !p.cities.length).map((p) => p.region);
  const rest = (places.data ?? []).flatMap((p) => p.cities).sort((a, b) => a.localeCompare(b, 'ru'));
  const all = [...main, ...rest];
  const options = (value && !all.includes(value) ? [value, ...all] : all).map((c) => ({ id: c, label: c }));
  // Поле подставляет значение по уже загруженному списку.
  return <Picker key={places.data ? 'ready' : 'loading'} label="Город" showLabel search value={value || null} options={options} onChange={onChange} isDisabled={!places.data} testId={testId} />;
}

export function PlaceFields({ value, onChange, testId }: { value: Place; onChange: (place: Place) => void; testId: string }) {
  const access = useLoad(fetchLeagueAccess, 'league-access');
  const countries = access.data?.countries ?? [value.country];
  return (
    <>
      <Picker label="Страна" showLabel value={value.country} options={countries.map((c) => ({ id: c, label: c }))} onChange={(country) => country !== value.country && onChange({ country, city: '' })} testId={testId + '-country'} />
      {value.country === HOME_COUNTRY ? (
        <CitySelect value={value.city} onChange={(city) => onChange({ ...value, city })} testId={testId + '-city'} />
      ) : (
        <TextField value={value.city} onChange={(city) => onChange({ ...value, city })}>
          <Label>Город</Label>
          <Input maxLength={120} className="rounded-xl" data-testid={testId + '-city'} />
        </TextField>
      )}
    </>
  );
}
