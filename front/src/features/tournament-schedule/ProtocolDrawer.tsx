'use client';

/* Итоговый протокол ✳ (30.11.2026; TZ §4.3, §4.8; flows/06 Э6.7, Э6.9; решение совещания 04.11.2026). Закрывает
   протокол только главный судья и только сыгранный турнир (`canClose` с сервера), с подтверждением; сутки после
   этого правит счёт только он, потом турнир завершается и рейтинг пересчитывается — это делает сервер
   (`tournaments/protocol.ts`).

   ✳ (01.12.2026, решение владельца продукта: «убрать всё») — ни значков состояния («Сыгран», «Правка до…»), ни
   кнопки «Протокол» с панелью: когда закрыть можно, в нижней полосе — одна «Отправить» (одним словом ✳ 07.12.2026; куда — в окне подтверждения; закрыть протокол — это и
   есть отправить его председателю ГСК, у того — вкладка «Протокол», `ProtocolView`); итог — тостом.

   ✳ (27.12.2026, решение владельца продукта) Администратор федерации отправляет и сам: у закрытого протокола на том же
   месте — «Утвердить» (`canApprove`): турнир завершён сразу. Кнопка — в «Расписании» и на «Столах». */

import { AlertDialog, Button, toast } from '@heroui/react';
import { Check, Send } from 'lucide-react';
import { useEffect, useState } from 'react';

import { approveProtocol, closeProtocol, useProtocol } from '@/entities/tournament';
import { AlertSheet } from '@/shared/ui/ModalSheet';

import { PrintLink } from './PrintLink';

const pad = (n: number) => String(n).padStart(2, '0');
const when = (d: Date) => pad(d.getDate()) + '.' + pad(d.getMonth() + 1) + ', ' + pad(d.getHours()) + ':' + pad(d.getMinutes());

export function ProtocolClose({ tournamentId, rev, onChanged }: { tournamentId: string; rev: number; onChanged: () => void }) {
  const loaded = useProtocol(tournamentId);
  const { reload } = loaded;
  // Правка счёта или перечитанное расписание — протокол тоже перечитывается.
  useEffect(() => {
    if (rev) reload();
  }, [rev, reload]);
  const [busy, setBusy] = useState(false);
  const p = loaded.data;
  if (!p || p.state === 'playing') return null;
  // Сыгранный турнир печатают и до отправки ✳ (30.12.2026).
  const print = <PrintLink tournamentId={tournamentId} />;
  if (!p.canClose && !p.canApprove) return print;
  const approving = p.canApprove;

  async function submit() {
    setBusy(true);
    try {
      if (approving) {
        await approveProtocol(tournamentId);
        toast.success('Турнир завершён');
      } else {
        const until = (await closeProtocol(tournamentId)).editableUntil;
        toast.success('Протокол отправлен в ГСК' + (until ? ' · правка до ' + when(until) : ''));
      }
      reload();
      onChanged();
    } catch (e) {
      toast.danger((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
    {print}
    <AlertDialog>
      <Button variant="primary" className="rounded-xl" isDisabled={busy} data-testid={approving ? 'protocol-approve' : 'protocol-close'}>
        {approving ? <Check size={16} /> : <Send size={16} />} {approving ? 'Утвердить' : 'Отправить'}
      </Button>
      <AlertSheet className="rounded-xl" testId="protocol-close-confirm">
        <AlertDialog.Header>
          <AlertDialog.Icon status="warning" />
          <AlertDialog.Heading>{approving ? 'Утвердить протокол и завершить турнир?' : 'Закрыть протокол и отправить в ГСК?'}</AlertDialog.Heading>
        </AlertDialog.Header>
        <AlertDialog.Body>
          <p className="text-[14px]">{approving ? 'Счёт больше не изменить' + (p.isRating ? ', рейтинг пересчитается.' : '.') : 'Сутки после закрытия счёт ещё можно исправить' + (p.isRating ? ', потом рейтинг пересчитается.' : '.')}</p>
        </AlertDialog.Body>
        <AlertDialog.Footer>
          <Button slot="close" variant="tertiary" className="rounded-xl">
            Отмена
          </Button>
          <Button slot="close" variant="primary" className="rounded-xl" onPress={() => void submit()} data-testid={approving ? 'protocol-approve-ok' : 'protocol-close-ok'}>
            {approving ? 'Утвердить' : 'Отправить'}
          </Button>
        </AlertDialog.Footer>
      </AlertSheet>
    </AlertDialog>
    </>
  );
}
