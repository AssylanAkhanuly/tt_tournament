"use client";

/* Выбор спортсменов для заявки: поиск и список, под именем — взнос и причина отказа. Один у заявки на турнир и у заявки на
   несколько разрядов ✳ (30.12.2026). Имя выбранного запоминается: после нового поиска его в выдаче может не быть. */

import { Chip, SearchField, Spinner } from "@heroui/react";
import { useEffect, useState } from "react";

import { num2 } from "@/entities/rating/lib/format";
import { fetchApplicationCandidates, type ApplicationAthlete } from "@/entities/tournament";
import { PeopleList } from "@/shared/ui/PeopleList";

/** Выдача с задержкой: запрос — когда ввод замер, а не на каждую букву. */
function useCandidates(tournamentId: string, as: string, q: string) {
  const [state, setState] = useState<{ list: ApplicationAthlete[]; error: string | null } | null>(null);
  useEffect(() => {
    let live = true;
    const timer = setTimeout(() => {
      fetchApplicationCandidates(tournamentId, as, q).then(
        (list) => live && setState({ list, error: null }),
        (e: Error) => live && setState({ list: [], error: e.message }),
      );
    }, 250);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [tournamentId, as, q]);
  return { list: state?.list ?? null, error: state?.error ?? null };
}

/** «2010 · Алматы · 12,40» — по чему тренер узнаёт своего. */
export const athleteDetails = (a: ApplicationAthlete) =>
  [a.birthYear, a.region, a.rating === null ? null : num2(a.rating)].filter((x) => x !== null && x !== "").join(" · ");

/** Взнос года у кандидата ✳ (09.12.2026, TZ §9.2): тренер видит, кого заявка не пропустит, до подачи. */
const FEE: Record<"paid" | "review" | "unpaid" | "free", { label: string; color: "success" | "warning" | "danger" | "default" }> = {
  paid: { label: "Взнос оплачен", color: "success" },
  review: { label: "Взнос на проверке", color: "warning" },
  unpaid: { label: "Взнос не оплачен", color: "danger" },
  free: { label: "До 18 лет — без взноса", color: "default" },
};
export function FeeChip({ fee, year }: { fee: "paid" | "review" | "unpaid" | "free"; year?: number }) {
  return (
    <Chip size="sm" variant="soft" color={FEE[fee].color} className="mt-0.5 w-fit" data-testid="application-fee" data-fee={fee}>
      {FEE[fee].label}{year && fee !== "free" ? " · " + year : ""}
    </Chip>
  );
}

export function AthletePicker({ tournamentId, as, value, onChange, reasons }: {
  tournamentId: string;
  as: string;
  /** Выбранные: id → имя. */
  value: Map<string, string>;
  onChange: (v: Map<string, string>) => void;
  /** Отказ по спортсменам: id → причина. */
  reasons: Map<string, string>;
}) {
  const [q, setQ] = useState("");
  const found = useCandidates(tournamentId, as, q);
  return (
    <>
      <SearchField aria-label="Поиск спортсменов" value={q} onChange={setQ} autoFocus>
        <SearchField.Group className="rounded-xl">
          <SearchField.SearchIcon />
          <SearchField.Input placeholder="Фамилия или имя" data-testid="application-search" />
          <SearchField.ClearButton />
        </SearchField.Group>
      </SearchField>
      <div className="h-72 overflow-y-auto max-md:h-auto max-md:min-h-0 max-md:flex-1">
        {found.error ? (
          <p className="py-6 text-center text-[13px] text-red-600">{found.error}</p>
        ) : !found.list ? (
          <Spinner className="mx-auto my-6 block" />
        ) : (
          <PeopleList
            label="Спортсмены"
            people={found.list}
            selected={new Set(value.keys())}
            onChange={(ids) => {
              const names = new Map(found.list!.map((a) => [a.id, a.name]));
              onChange(new Map([...ids].map((id) => [id, names.get(id) ?? value.get(id) ?? ""])));
            }}
            details={athleteDetails}
            refused={(a) => reasons.has(a.id)}
            extra={(a) => (
              <>
                {a.fee && <FeeChip fee={a.fee} year={a.feeYear} />}
                {reasons.has(a.id) && (
                  <span className="text-[12px] text-red-600" data-testid="application-reason">{reasons.get(a.id)}</span>
                )}
              </>
            )}
            testId="application"
          />
        )}
      </div>
    </>
  );
}
