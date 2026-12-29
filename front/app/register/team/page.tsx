/* Регистрация представителя команды ЕЛНТ ✳ (29.12.2026; LEAGUE.md «Заявка команды»). Страница открыта без входа. */

import type { Metadata } from 'next';

import { RegisterView } from '@/views/access';

export const metadata: Metadata = { title: 'Регистрация — ФНТ РК' };

export default function RegisterTeamPage() {
  return <RegisterView as="team" />;
}
