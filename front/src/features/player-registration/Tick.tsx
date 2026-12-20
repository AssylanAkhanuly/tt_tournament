'use client';

/* Отметка с подписью — согласие и достоверность данных ✳ (20.12.2026). */

import { Checkbox, Label } from '@heroui/react';
import type { ReactNode } from 'react';

import { FieldError } from '@/shared/ui/FieldError';

export function Tick({ on, onChange, error, testId, children }: { on: boolean; onChange: (v: boolean) => void; error?: string; testId: string; children: ReactNode }) {
  return (
    <>
      <Checkbox isSelected={on} onChange={onChange} data-testid={testId}>
        <Checkbox.Content>
          <Checkbox.Control>
            <Checkbox.Indicator />
          </Checkbox.Control>
          <Label className="text-[13px]">{children}</Label>
        </Checkbox.Content>
      </Checkbox>
      <FieldError text={error} testId={testId + '-error'} />
    </>
  );
}
