'use client';

/* «Изменение данных» ✳ (30.11.2026, flows/14 Э14.9 — спортсмен, flows/00j Э0.8 — судья; ACCESS.md «Свои
   данные»). Один экран на оба кабинета: фото (окно с обрезкой — то же, что у члена сборной), контакты
   черновиком и данные федерации **на чтение** — ФИО и регион ведёт председатель ГСК, клуб и регион
   спортсмен не выбирает (в них зовут). Серая страница с белыми карточками, как профиль. */

import { Spinner } from '@heroui/react';
import { Camera } from 'lucide-react';
import type { ReactNode } from 'react';

import { setMyAvatar, useMyProfile, useSession } from '@/entities/session';
import { ContactsForm } from '@/features/my-contacts';
import { placeholderFigure } from '@/shared/lib/figure';
import { ImageDialog } from '@/widgets/national';

const CARD = 'flex min-w-0 flex-col rounded-2xl border border-neutral-200/80 bg-shell-page p-5';

function Section({ title, testId, children }: { title: string; testId: string; children: ReactNode }) {
  return (
    <section className={CARD} data-testid={testId}>
      <h2 className="m-0 mb-4 text-[15px] font-semibold">{title}</h2>
      {children}
    </section>
  );
}

export function MyDataBoard() {
  const profile = useMyProfile();
  const session = useSession();
  const p = profile.data;
  if (!p) {
    return profile.error ? (
      <p className="m-0 p-6 text-[13px] text-red-600" data-testid="my-data-error">
        {profile.error}
      </p>
    ) : (
      <Spinner className="m-auto self-center" />
    );
  }
  return (
    <div className="h-full min-h-0 overflow-y-auto bg-neutral-100 md:bg-transparent" data-testid="my-data">
      <div className="grid gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <Section title="Фото" testId="my-data-photo">
          <div className="flex items-center gap-5">
            <div className="grid size-28 shrink-0 place-items-center overflow-hidden rounded-full border-4 border-white bg-[linear-gradient(180deg,var(--card),var(--color-neutral-100))] ring-1 ring-neutral-200">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={p.avatar ?? placeholderFigure(p.id, '')}
                alt={p.name}
                className={'size-full object-cover ' + (p.avatar ? '' : 'origin-top scale-[1.2] object-top')}
                data-testid="my-data-avatar"
                data-photo={p.avatar ? 'yes' : 'no'}
              />
            </div>
            <ImageDialog save={setMyAvatar} kind="avatar" has={!!p.avatar} onChanged={profile.reload}>
              <span className="flex items-center gap-2 rounded-xl border border-neutral-200 px-3 py-2 text-[14px] font-medium hover:bg-neutral-50">
                <Camera size={16} /> {p.avatar ? 'Сменить фото' : 'Загрузить фото'}
              </span>
            </ImageDialog>
          </div>
        </Section>

        <Section title="Контакты" testId="my-data-contacts">
          <ContactsForm
            profile={p}
            onSaved={() => {
              profile.reload();
              session.reload();
            }}
          />
        </Section>

        <Section title="Данные федерации" testId="my-data-federation">
          <dl className="m-0 grid gap-3 text-[14px]">
            <div className="flex flex-col gap-0.5">
              <dt className="text-[12.5px] text-neutral-500">ФИО</dt>
              <dd className="m-0 font-medium" data-testid="my-data-name">{p.name}</dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className="text-[12.5px] text-neutral-500">Регион</dt>
              <dd className="m-0 font-medium" data-testid="my-data-region">{p.region || '—'}</dd>
            </div>
          </dl>
        </Section>
      </div>
    </div>
  );
}
