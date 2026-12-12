'use client';

/* Итоговый протокол ✳ (30.11.2026; TZ §4.3, §4.8; flows/06 Э6.7, Э6.9; решение совещания 04.11.2026). Закрывает
   протокол только главный судья и только сыгранный турнир (`canClose` с сервера), с подтверждением; сутки после
   этого правит счёт только он, потом турнир завершается и рейтинг пересчитывается — это делает сервер
   (`tournaments/protocol.ts`).

   ✳ (01.12.2026, решение владельца продукта: «убрать всё») — ни значков состояния («Сыгран», «Правка до…»), ни
   кнопки «Протокол» с панелью: когда закрыть можно, в нижней полосе — одна «Отправить» (одним словом ✳ 07.12.2026; куда — в окне подтверждения; закрыть протокол — это и
   есть отправить его председателю ГСК, у того — вкладка «Протокол», `ProtocolView`); итог — тостом. */

import { AlertDialog, Button, toast } from '@heroui/react';
import { Send } from 'lucide-react';
import { useEffect, useState } from 'react';

import { closeProtocol, useProtocol } from '@/entities/tournament';
import { AlertSheet } from '@/shared/ui/ModalSheet';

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
  if (!p?.canClose) return null;

  async function close() {
    setBusy(true);
    try {
      const until = (await closeProtocol(tournamentId)).editableUntil;
      reload();
      toast.success('Протокол отправлен в ГСК' + (until ? ' · правка до ' + when(until) : ''));
      onChanged();
    } catch (e) {
      toast.danger((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AlertDialog>
      <Button variant="primary" className="rounded-xl" isDisabled={busy} data-testid="protocol-close">
        <Send size={16} /> Отправить
      </Button>
      <AlertSheet className="rounded-xl" testId="protocol-close-confirm">
        <AlertDialog.Header>
          <AlertDialog.Icon status="warning" />
          <AlertDialog.Heading>Закрыть протокол и отправить в ГСК?</AlertDialog.Heading>
        </AlertDialog.Header>
        <AlertDialog.Body>
          <p className="text-[14px]">Сутки после закрытия счёт правит только главный судья, потом рейтинг пересчитается.</p>
        </AlertDialog.Body>
        <AlertDialog.Footer>
          <Button slot="close" variant="tertiary" className="rounded-xl">
            Отмена
          </Button>
          <Button slot="close" variant="primary" className="rounded-xl" onPress={() => void close()} data-testid="protocol-close-ok">
            Отправить
          </Button>
        </AlertDialog.Footer>
      </AlertSheet>
    </AlertDialog>
  );
}
