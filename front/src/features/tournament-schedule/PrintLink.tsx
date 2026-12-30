/* «Печать» — печатный протокол соревнований в новой вкладке ✳ (30.12.2026): в «Результатах» и в полосе сыгранного расписания. */

import { Printer } from 'lucide-react';

export const PrintLink = ({ tournamentId, className = '' }: { tournamentId: string; className?: string }) => (
  <a href={`/print/tournaments/${tournamentId}/protocol`} target="_blank" rel="noreferrer" className={'relative z-10 inline-flex h-9 items-center gap-2 rounded-xl bg-neutral-100 px-3.5 text-[14px] font-medium text-neutral-900 outline-offset-2 outline-brand-500 hover:bg-neutral-200 focus-visible:outline-2 ' + className} data-testid="protocol-print">
    <Printer size={16} /> Печать
  </a>
);
