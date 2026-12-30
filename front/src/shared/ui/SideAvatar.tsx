'use client';

/* Фото стороны матча ✳ (30.12.2026): один человек — `PersonAvatar`, пара и команда — стопкой своих игроков (`PeopleStack`). */

import { PeopleStack } from './PeopleStack';
import { PersonAvatar } from './PersonAvatar';

export type SidePerson = { id: string; name: string; avatar?: string | null; sex?: string | null; members?: { id: string; name: string; avatar: string | null; sex?: string }[] };

export function SideAvatar({ person: p, size = 'sm', max = 3 }: { person: SidePerson; size?: 'sm' | 'md' | 'lg'; max?: number }) {
  if (p.members?.length) return <PeopleStack people={p.members} max={max} testId="side-avatar" />;
  return <PersonAvatar name={p.name} src={p.avatar} id={p.id} sex={p.sex} size={size} />;
}
