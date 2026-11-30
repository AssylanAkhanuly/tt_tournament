'use client';

/* Состояние документа судьи чипом ✳ (30.11.2026, flows/05 Э5.6, flows/00j Э0.11): принят — зелёным с
   баллами, отклонён — красным, на проверке — акцентом, черновик — серым. Причина отказа — строкой рядом,
   её рисует вызывающий: в таблице ей нужно место. HeroUI `Chip`. */

import { Chip } from '@heroui/react';

import { pointsText, STATUS_LABEL, type RefereeDocument } from './api';

const COLOR = { draft: 'default', submitted: 'accent', accepted: 'success', rejected: 'danger' } as const;

export function DocumentStatusChip({ doc }: { doc: Pick<RefereeDocument, 'status' | 'points'> }) {
  return (
    <Chip size="sm" variant="soft" color={COLOR[doc.status]} data-testid="document-status" data-status={doc.status}>
      {STATUS_LABEL[doc.status]}
      {doc.status === 'accepted' && ' · ' + pointsText(doc.points)}
    </Chip>
  );
}
