/* Пара или команда карточкой ✳ (30.12.2026): игроки стопкой фото, у команды — название и под ним игроки, у пары — оба имени;
   справа — рейтинг стороны. Одна у состава турнира, «Лучших по рейтингу», страницы спортсмена и сайта. */

import { PeopleStack, type StackPerson } from './PeopleStack';

export function SideCard({ title, members, rating, onPress, on = false, testId }: { title: string; members: StackPerson[]; rating: number | null; onPress?: () => void; on?: boolean; testId: string }) {
  const Tag = onPress ? 'button' : 'div';
  return (
    <Tag
      {...(onPress ? { type: 'button' as const, onClick: onPress } : {})}
      className={'flex min-w-0 items-center gap-4 rounded-3xl bg-white p-5 text-left outline-offset-2 outline-qtt-teal focus-visible:outline-2 ' + (onPress ? 'cursor-pointer transition-shadow hover:shadow-md ' : '') + (on ? 'ring-2 ring-qtt-teal' : '')}
      data-testid={testId}
      data-name={title || members.map((m) => m.name).join(' / ')}
    >
      <PeopleStack people={members} max={3} />
      <span className="min-w-0 flex-1 leading-snug">
        {title && <span className="block truncate text-[16px] font-semibold text-neutral-900">{title}</span>}
        {members.map((m) => (
          <span key={m.id} className={'block truncate ' + (title ? 'text-[13px] text-neutral-600' : 'text-[14px] font-semibold text-neutral-900')}>{m.name}</span>
        ))}
      </span>
      {rating !== null && <span className="shrink-0 text-[18px] font-semibold tabular-nums" title="Рейтинг">{rating.toFixed(2).replace('.', ',')}</span>}
    </Tag>
  );
}
