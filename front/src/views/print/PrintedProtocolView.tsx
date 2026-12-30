'use client';

/* Протокол соревнований на печать ✳ (30.12.2026, образец федерации «Протокол ЧРК»): листы A4 на белом, чёрным; каждый разряд — с
   нового листа. «Печать» — окно печати браузера, оттуда же PDF. Данные — `server/tournaments/printedProtocol.ts`. */

import { Button, Spinner } from '@heroui/react';
import { Printer } from 'lucide-react';
import { useEffect, useState } from 'react';

import type { PrintedProtocol, PrintedSide } from '@/server/tournaments/printedProtocol';

const day = (iso: string | null) => (iso ? iso.split('-').reverse().join('.') : '');
const num2 = (n: number) => n.toFixed(2).replace('.', ',');
const CELL = 'border border-neutral-500 px-1.5 py-1 align-middle';
const HEAD = CELL + ' bg-neutral-100 font-semibold';
const TABLE = 'w-full border-collapse text-[11px] leading-tight';
const H2 = 'm-0 mt-6 mb-2 text-[15px] font-semibold break-after-avoid';
const H3 = 'm-0 mt-4 mb-1.5 text-[12px] font-semibold break-after-avoid';

function useProtocolPrint(id: string) {
  const [state, setState] = useState<{ data?: PrintedProtocol; error?: string }>({});
  useEffect(() => {
    fetch(`/api/tournaments/${id}/protocol/print/`, { credentials: 'include' })
      .then(async (r) => (r.ok ? setState({ data: await r.json() }) : setState({ error: ((await r.json().catch(() => ({}))) as { detail?: string }).detail ?? 'Протокол не загрузился' })))
      .catch(() => setState({ error: 'Протокол не загрузился' }));
  }, [id]);
  return state;
}

/** Шапка листа: соревнования, место, даты, разряд. */
function SheetHead({ p, label }: { p: PrintedProtocol; label?: string }) {
  return (
    <header className="border-b-2 border-black pb-2 text-center">
      <p className="m-0 text-[17px] font-semibold text-balance">{p.name}</p>
      <p className="m-0 mt-1 flex justify-between text-[12px]">
        <span>{[p.city, p.venue].filter(Boolean).join(', ')}</span>
        <span>{[day(p.startsOn), day(p.endsOn)].filter(Boolean).join(' – ')}</span>
      </p>
      {label && <p className="m-0 mt-2 text-[15px] font-semibold">{label}</p>}
    </header>
  );
}

function Participants({ p }: { p: PrintedProtocol }) {
  return (
    <>
      <h2 className={H2}>Участники</h2>
      {p.regions.map((r) => (
        <section key={r.region} className="mb-4" data-testid="print-region">
          <h3 className={H3}>{r.region || 'Регион не указан'}</h3>
          <table className={TABLE}>
            <thead>
              <tr><th className={HEAD + ' w-8'}>№</th><th className={HEAD + ' text-left'}>Фамилия, имя</th><th className={HEAD + ' w-28'}>Дата рождения</th><th className={HEAD + ' w-20'}>Рейтинг</th></tr>
            </thead>
            <tbody>
              {r.people.map((a, i) => (
                <tr key={i} className="break-inside-avoid"><td className={CELL + ' text-center'}>{i + 1}</td><td className={CELL}>{a.name}</td><td className={CELL + ' text-center'}>{day(a.birthDate) || a.birthYear || ''}</td><td className={CELL + ' text-right tabular-nums'}>{a.rating === null ? '' : num2(a.rating)}</td></tr>
              ))}
              <tr><td className={CELL} colSpan={3}>{r.representative ? `Тренер-представитель: ${r.representative}` : 'Тренер-представитель:'}</td><td className={CELL + ' text-right font-semibold tabular-nums'}>{num2(r.total)}</td></tr>
            </tbody>
          </table>
        </section>
      ))}
    </>
  );
}

const Name = ({ s, won }: { s: PrintedSide | null; won?: boolean }) => (
  <span className="flex justify-between gap-2"><span className={won ? 'font-semibold' : ''}>{s?.name ?? ''}</span><span className="text-right text-neutral-600">{s?.region}</span></span>
);

function Places({ list }: { list: PrintedProtocol['events'][number]['places'] }) {
  if (!list.length) return null;
  return (
    <>
      <h3 className={H3}>Итоговые места</h3>
      <table className={TABLE} data-testid="print-places">
        <thead><tr><th className={HEAD + ' w-16'}>Место</th><th className={HEAD + ' text-left'}>Участник</th><th className={HEAD + ' w-1/3 text-left'}>Регион</th></tr></thead>
        <tbody>
          {list.map((r, i) => <tr key={i} className={'break-inside-avoid ' + (r.place <= 3 ? 'font-semibold' : '')}><td className={CELL + ' text-center'}>{r.place}</td><td className={CELL}>{r.name}</td><td className={CELL}>{r.region}</td></tr>)}
        </tbody>
      </table>
    </>
  );
}

function Group({ g }: { g: PrintedProtocol['events'][number]['groups'][number] }) {
  return (
    <section className="break-inside-avoid" data-testid="print-group">
      <h3 className={H3}>Группа {g.name}</h3>
      <table className={TABLE}>
        <thead>
          <tr><th className={HEAD + ' w-7'}>№</th><th className={HEAD + ' text-left'}>Участник</th>{g.rows.map((_, i) => <th key={i} className={HEAD + ' w-[4.5rem]'}>{i + 1}</th>)}<th className={HEAD + ' w-12'}>Очки</th><th className={HEAD + ' w-12'}>Место</th></tr>
        </thead>
        <tbody>
          {g.rows.map((r, i) => (
            <tr key={i}>
              <td className={CELL + ' text-center'}>{i + 1}</td><td className={CELL}><Name s={r} /></td>
              {r.cells.map((c, j) => <td key={j} className={CELL + ' text-center tabular-nums ' + (i === j ? 'bg-neutral-300' : '')}>{c && <><b className="font-semibold">{c.score}</b>{c.games && <span className="block text-[9px]">({c.games})</span>}</>}</td>)}
              <td className={CELL + ' text-center tabular-nums'}>{r.points}</td><td className={CELL + ' text-center font-semibold'}>{r.place ?? ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function Round({ r }: { r: PrintedProtocol['events'][number]['rounds'][number] }) {
  return (
    <section data-testid="print-round">
      <h3 className={H3}>{r.title}</h3>
      <table className={TABLE + ' table-fixed'}>
        <thead><tr><th className={HEAD + ' w-9'}>№</th><th className={HEAD + ' text-left'}>Участник</th><th className={HEAD + ' text-left'}>Участник</th><th className={HEAD + ' w-36'}>Счёт</th></tr></thead>
        <tbody>
          {r.matches.map((m) => <tr key={m.number} className="break-inside-avoid"><td className={CELL + ' text-center'}>{m.number}</td><td className={CELL}><Name s={m.a} won={m.winner === 'a'} /></td><td className={CELL}><Name s={m.b} won={m.winner === 'b'} /></td><td className={CELL + ' text-center tabular-nums'}><b className="font-semibold">{m.score}</b>{m.games && ` (${m.games})`}</td></tr>)}
        </tbody>
      </table>
    </section>
  );
}

const Signature = ({ role, name }: { role: string; name: string | null }) => (
  <p className="m-0 flex items-end gap-3 text-[13px]"><span className="w-56">{role}</span><span className="h-6 flex-1 border-b border-black" /><span className="w-64">{name ?? ''}</span></p>
);

export function PrintedProtocolView({ id }: { id: string }) {
  const { data: p, error } = useProtocolPrint(id);
  if (error) return <p className="p-6 text-[14px] text-red-600" data-testid="print-error">{error}</p>;
  if (!p) return <Spinner className="mx-auto my-24 block" />;
  return (
    <div className="min-h-screen bg-neutral-200 py-6 text-black print:bg-white print:py-0" data-testid="printed-protocol">
      <Button variant="primary" className="fixed top-4 right-4 z-10 rounded-xl print:hidden" onPress={() => window.print()} data-testid="print-open"><Printer size={16} /> Печать</Button>
      <main className="mx-auto w-[210mm] max-w-full bg-white p-[12mm] print:w-auto print:p-0">
        <SheetHead p={p} />
        <h1 className="m-0 mt-5 text-center text-[20px] font-semibold">Протокол соревнований</h1>
        <Participants p={p} />
        {p.events.some((e) => e.places.length > 0) && (
          <section className="break-before-page not-print:mt-10" data-testid="print-medals">
            <h2 className={H2}>Призёры</h2>
            {p.events.filter((e) => e.places.length).map((e) => <section key={e.id} className="break-inside-avoid"><Places3 e={e} /></section>)}
          </section>
        )}
        {p.events.map((e) => (
          <section key={e.id} className="break-before-page not-print:mt-12" data-testid="print-event">
            <SheetHead p={p} label={e.label} />
            {e.groups.map((g) => <Group key={g.name} g={g} />)}
            {e.rounds.map((r) => <Round key={r.title} r={r} />)}
            <Places list={e.places} />
          </section>
        ))}
        <footer className="mt-12 flex break-inside-avoid flex-col gap-6" data-testid="print-signatures">
          <Signature role="Главный судья" name={p.chief} />
          <Signature role="Главный секретарь" name={p.secretary} />
        </footer>
      </main>
    </div>
  );
}

/** Призёры разряда: третьих мест бывает два. */
const Places3 = ({ e }: { e: PrintedProtocol['events'][number] }) => (
  <>
    <h3 className={H3}>{e.label}</h3>
    <table className={TABLE}>
      <tbody>{e.places.filter((r) => r.place <= 3).map((r, i) => <tr key={i}><td className={CELL + ' w-16 text-center font-semibold'}>{r.place}</td><td className={CELL}>{r.name}</td><td className={CELL + ' w-1/3'}>{r.region}</td></tr>)}</tbody>
    </table>
  </>
);
