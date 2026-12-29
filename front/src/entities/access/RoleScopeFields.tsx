'use client';

/* Роль и её область — поля окна выдачи роли и окна приглашения (flows/01 Э1.11) ✳ (30.11.2026).
   Роль — выбором из списка (кнопками четырнадцать ролей занимали бы весь диалог). Под ней — только
   та область, которая у роли бывает: регион у старшего тренера региона, группа у тренера сборной, клуб
   у администратора клуба; у остальных роль на всю систему, и выбирать нечего. Смена роли сбрасывает
   область — иначе окно показало бы область, которой у новой роли нет. */

import { Picker } from '@/shared/ui/Picker';

import type { AccessOptions, RoleChoice } from './api';

export const EMPTY_CHOICE: RoleChoice = { kind: '', region: '', ageGroup: '', clubId: '', divisionId: '' };

/** Выбор полный: роль есть, и у роли с областью выбрана область. */
export function choiceReady(options: AccessOptions | null, c: RoleChoice): boolean {
  const scope = options?.roles.find((r) => r.kind === c.kind)?.scope;
  if (!scope) return false;
  if (scope === 'region') return !!c.region;
  if (scope === 'age_group') return !!c.ageGroup;
  if (scope === 'club') return !!c.clubId;
  if (scope === 'division') return !!c.divisionId;
  return true;
}

export function RoleScopeFields({
  options,
  value,
  onChange,
}: {
  options: AccessOptions | null;
  value: RoleChoice;
  onChange: (c: RoleChoice) => void;
}) {
  const scope = options?.roles.find((r) => r.kind === value.kind)?.scope;
  return (
    <div className="flex flex-col gap-4">
      <Picker
        label="Роль"
        showLabel
        testId="grant-kind"
        value={value.kind || null}
        options={(options?.roles ?? []).map((r) => ({ id: r.kind, label: r.label }))}
        onChange={(kind) => onChange({ ...EMPTY_CHOICE, kind })}
        isDisabled={!options}
      />
      {scope === 'region' && (
        <Picker
          label="Регион"
          showLabel
          search
          testId="grant-region"
          value={value.region || null}
          options={(options?.regions ?? []).map((r) => ({ id: r, label: r }))}
          onChange={(region) => onChange({ ...value, region })}
        />
      )}
      {scope === 'age_group' && (
        <Picker
          label="Возрастная группа"
          showLabel
          testId="grant-age-group"
          value={value.ageGroup || null}
          options={(options?.ageGroups ?? []).map((g) => ({ id: g.id, label: g.label }))}
          onChange={(ageGroup) => onChange({ ...value, ageGroup })}
        />
      )}
      {scope === 'club' && (
        <Picker
          label="Клуб"
          showLabel
          search
          testId="grant-club"
          value={value.clubId || null}
          options={(options?.clubs ?? []).map((c) => ({ id: c.id, label: c.name }))}
          onChange={(clubId) => onChange({ ...value, clubId })}
        />
      )}
      {scope === 'division' && (
        <Picker
          label="Лига"
          showLabel
          search
          testId="grant-division"
          value={value.divisionId || null}
          options={(options?.divisions ?? []).map((d) => ({ id: d.id, label: d.name }))}
          onChange={(divisionId) => onChange({ ...value, divisionId })}
        />
      )}
    </div>
  );
}
