'use client';

/* Данные о себе ✳ (20.12.2026): ФИО, дата рождения, пол, регион — одни поля на регистрацию и на исправление возвращённого;
   у судьи ✳ 21.12.2026 регионы — только Казахстана. */

import { SEX_LABEL, useSignupRegions, type PersonalData, type Sex } from '@/entities/access';
import { TextInput } from '@/shared/kit/app';
import { DateInput } from '@/shared/ui/DateInput';
import { FieldError } from '@/shared/ui/FieldError';
import { Picker } from '@/shared/ui/Picker';

const SEXES = (Object.keys(SEX_LABEL) as Sex[]).map((id) => ({ id, label: SEX_LABEL[id] }));

export function PersonalFields({ value, onChange, errors, as = 'player' }: { value: PersonalData; onChange: (v: PersonalData) => void; errors: Record<string, string>; as?: 'player' | 'referee' }) {
  const regions = useSignupRegions(as);
  const set = (patch: Partial<PersonalData>) => onChange({ ...value, ...patch });
  return (
    <>
      <TextInput label="Фамилия, имя, отчество" autoComplete="name" value={value.name} onChange={(name) => set({ name })} bad={!!errors.name} />
      <FieldError text={errors.name} testId="error-name" />
      <DateInput label="Дата рождения" value={value.birthDate} onChange={(birthDate) => set({ birthDate })} testId="register-birth" />
      <FieldError text={errors.birth_date} testId="error-birth" />
      <Picker label="Пол" showLabel testId="register-sex" value={value.sex} options={SEXES} onChange={(sex) => set({ sex: sex as Sex })} />
      <FieldError text={errors.sex} testId="error-sex" />
      <Picker
        label="Регион"
        showLabel
        search
        testId="register-region"
        value={value.region || null}
        options={(regions.data ?? []).map((r) => ({ id: r, label: r }))}
        onChange={(region) => set({ region })}
      />
      <FieldError text={errors.region ?? (regions.error ? 'Регионы не загрузились: ' + regions.error : undefined)} testId="error-region" />
    </>
  );
}
