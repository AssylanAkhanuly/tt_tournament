'use client';

/* Вкладка «Результаты» турнира ✳ (01.12.2026, решения владельца продукта: «сыгранный турнир уходит в ГСК — по
   флоу», flows/05 Э5.10; вид — как «Race Result» Formula E, pin 1124422231968969490).

   ✳ (01.12.2026) Белое поле, как у остальных вкладок, без заголовка стоймя и фото фоном (решение владельца
   продукта). Сверху — пьедестал: три плитки с фото (фигура из профиля сборной, иначе фото профиля) — 2 · 1 · 3, первая выше и светлая,
   у каждой крупный номер места стоймя. Ниже — итоговые места строками: номер (первые три — в светлой плашке), фото,
   имя и фамилия заглавными, регион; справа — изменение рейтинга (после завершения), иначе победы–поражения.
   Внизу мелко — правки счёта, если были. */

import { Spinner } from '@heroui/react';

import { useProtocol, type Placing } from '@/entities/tournament';
import { placeholderFigure } from '@/shared/lib/figure';

const POSTER = 'font-[family-name:var(--font-poster)]';
const num = (v: number) => (v > 0 ? '+' : '') + v.toFixed(2).replace('.', ',');

/** «Фамилия Имя Отчество» → имя сверху, ФАМИЛИЯ снизу (как «Maximilian / GÜNTHER»). */
function Name({ name, big = false }: { name: string; big?: boolean }) {
  const [surname, ...rest] = name.split(/\s+/);
  return (
    <span className="flex min-w-0 flex-col leading-[1.05]">
      <span className={'truncate ' + (big ? 'text-[13px]' : 'text-[12px]') + ' text-neutral-500'}>{rest.slice(0, 1).join(' ') || ' '}</span>
      <span className={POSTER + ' truncate font-bold tracking-wide text-neutral-900 uppercase ' + (big ? 'text-[22px]' : 'text-[19px]')}>{surname}</span>
    </span>
  );
}

function Tile({ p, first = false }: { p: Placing | undefined; first?: boolean }) {
  // Нет ни фигуры, ни фото — заглушка-контур, как у карточек игроков.
  const src = p ? (p.player.figure ?? p.player.avatar ?? placeholderFigure(p.player.id)) : null;
  return (
    <div
      className={'relative flex items-end overflow-hidden rounded-t-[14px] ' + (first ? 'h-52 bg-[#efe3c4]' : 'h-40 bg-neutral-100')}
      data-testid="results-podium"
      data-place={p?.place}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className={'absolute bottom-0 left-0 h-[112%] w-[78%] ' + (p?.player.figure || !p?.player.avatar ? 'object-contain object-bottom' : 'object-cover object-top')} />
      ) : (
        <span className="absolute inset-0 bg-neutral-200" />
      )}
      {p && (
        <span className={POSTER + ' absolute top-2 right-1.5 text-[44px] leading-none font-bold text-neutral-900 [writing-mode:vertical-rl]'}>
          {p.place}
        </span>
      )}
    </div>
  );
}

export function ProtocolView({ tournamentId }: { tournamentId: string }) {
  const loaded = useProtocol(tournamentId);
  const p = loaded.data;
  if (loaded.error) return <p className="p-6 text-[13px] text-red-600">{loaded.error}</p>;
  if (!p) return <Spinner className="m-auto" />;
  const delta = new Map(p.ratingChanges.map((c) => [c.player.id, c.delta]));
  const at = (place: number) => p.placings.find((x) => x.place === place);
  const final = p.state === 'final';

  return (
    <div className="min-h-0 flex-1 overflow-y-auto bg-white" data-testid="protocol-view" data-state={p.state}>
      <div className="mx-auto flex w-full max-w-3xl px-6 py-8 max-md:px-4">
        <div className="flex min-w-0 flex-1 flex-col gap-5">
          {p.placings.length > 0 ? (
            <>
              <div className="grid grid-cols-3 items-end gap-3" data-testid="results-podium-row">
                <Tile p={at(2)} />
                <Tile p={at(1)} first />
                <Tile p={at(3)} />
              </div>
              <ol className="m-0 flex list-none flex-col p-0" data-testid="results-list">
                {p.placings.map((x) => {
                  const d = delta.get(x.player.id);
                  return (
                    <li key={x.player.id} className="flex h-16 items-center gap-3 border-b border-neutral-200" data-testid="results-row" data-place={x.place}>
                      <span
                        className={
                          POSTER + ' grid size-9 shrink-0 place-items-center text-[20px] font-bold ' +
                          (x.place <= 3 ? (x.place === 1 ? 'bg-[#efe3c4] text-neutral-900' : 'bg-neutral-100 text-neutral-900') : 'text-neutral-700')
                        }
                      >
                        {x.place}
                      </span>
                      {x.player.avatar ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={x.player.avatar} alt="" className="size-9 shrink-0 rounded-[3px] object-cover" />
                      ) : (
                        <span className="size-9 shrink-0 rounded-[3px] bg-neutral-100" />
                      )}
                      <Name name={x.player.name} />
                      {x.player.region && <span className="ml-auto truncate text-[12px] text-neutral-500 max-sm:hidden">{x.player.region}</span>}
                      <span className={POSTER + ' w-20 shrink-0 text-right text-[24px] leading-none font-bold text-neutral-900 tabular-nums ' + (x.player.region ? '' : 'ml-auto')} data-testid="results-value">
                        {final && d !== undefined ? num(d) : `${x.wins}–${x.losses}`}
                      </span>
                    </li>
                  );
                })}
              </ol>
            </>
          ) : (
            <p className="m-0 text-[14px] text-neutral-500">Итоговых мест нет — результаты вносились вручную.</p>
          )}

          {/* Мелко внизу — только правки счёта, если были ✳ (01.12.2026: строки «кто закрыл» нет). */}
          <div className="flex flex-col gap-1 text-[12px] text-neutral-500" data-testid="protocol-meta">
            {p.corrections.map((c, i) => (
              <span key={i} data-testid="protocol-correction">
                Правка: {c.match} · {c.player1} — {c.player2} {c.score1}:{c.score2} · <span data-testid="protocol-correction-reason">{c.reason}</span> · {c.by}
              </span>
            ))}
            {final && !p.isRating && <span>Турнир не рейтинговый</span>}
          </div>
        </div>
      </div>
    </div>
  );
}
