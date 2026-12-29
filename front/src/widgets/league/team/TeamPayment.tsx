'use client';

/* Взнос команды ✳ (29.12.2026, LEAGUE.md «Заявка команды»): сумма лиги, чек и его проверка. Представитель прикладывает чек,
   финансовый менеджер подтверждает или возвращает с причиной — кнопки по `can`. HeroUI + Tailwind. */

import { Button, Input, Label, TextArea, TextField } from '@heroui/react';
import { FileText, Upload } from 'lucide-react';
import { useRef, useState } from 'react';

import { dayOf, decidePayment, money, teamReceiptUrl, uploadTeamReceipt, type TeamCard } from '@/entities/league';
import { FormDialog } from '@/shared/ui/FormDialog';
import { Panel } from '@/shared/ui/StatTile';

import { Fact, Fault, PaymentChip, useAct } from './parts';

export function TeamPayment({ team, onChanged }: { team: TeamCard; onChanged: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const { act, error, busy } = useAct(onChanged);
  const [open, setOpen] = useState<'accept' | 'reject' | null>(null);
  const [amount, setAmount] = useState('');
  const [comment, setComment] = useState('');
  const p = team.payment;
  if (!p) return null;
  const owned = team.side === 'owner';
  return (
    <Panel testId="team-payment-panel" title="Взнос" badge={<PaymentChip status={p.required ? p.status : 'free'} />}>
      {p.required && (
        <>
          <Fact label="Сумма">{p.fee === null ? 'Не задана' : money(p.fee)}</Fact>
          {p.status === 'confirmed' && <Fact label="Оплачено">{money(p.amount)}</Fact>}
          {p.receiptAt && (
            <Fact label="Чек">
              <a href={teamReceiptUrl(team.id)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-brand-700 hover:underline" data-testid="team-receipt">
                <FileText size={14} /> {dayOf(p.receiptAt)}
              </a>
            </Fact>
          )}
          {p.reason && <Fact label="Причина возврата" testId="team-payment-reason">{p.reason}</Fact>}
        </>
      )}
      {(team.can.receipt || team.can.checkPayment || error) && (
        <div className="flex flex-wrap items-center gap-2 px-4 py-3">
          {team.can.receipt && owned && (
            <>
              <input
                ref={input}
                type="file"
                accept="application/pdf,image/png,image/jpeg,image/webp"
                hidden
                data-testid="team-receipt-input"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) void act(() => uploadTeamReceipt(team.id, file));
                }}
              />
              <Button size="sm" variant="outline" className="rounded-xl" isDisabled={busy} onPress={() => input.current?.click()} data-testid="team-receipt-upload">
                <Upload size={16} /> {p.receiptAt ? 'Заменить чек' : 'Приложить чек'}
              </Button>
            </>
          )}
          {team.can.checkPayment && (
            <>
              <Button size="sm" variant="primary" className="rounded-xl" onPress={() => { setAmount(p.fee && Number(p.fee) ? String(Number(p.fee)) : ''); setOpen('accept'); }} data-testid="payment-accept">
                Подтвердить
              </Button>
              <Button size="sm" variant="tertiary" className="rounded-xl" onPress={() => { setComment(''); setOpen('reject'); }} data-testid="payment-reject">
                Вернуть чек
              </Button>
            </>
          )}
          <Fault text={error} />
        </div>
      )}
      {open === 'accept' && (
        <FormDialog
          title="Подтвердить взнос"
          submit="Подтвердить"
          testId="payment-accept-dialog"
          ready={Number(amount.replace(',', '.').replace(/\s/g, '')) > 0}
          onClose={() => setOpen(null)}
          onSubmit={async () => {
            await decidePayment(team.id, { decision: 'accept', amount });
            onChanged();
          }}
        >
          <TextField value={amount} onChange={setAmount} autoFocus>
            <Label>Сумма, ₸</Label>
            <Input inputMode="decimal" className="rounded-xl" data-testid="payment-amount" />
          </TextField>
        </FormDialog>
      )}
      {open === 'reject' && (
        <FormDialog
          title="Вернуть чек"
          submit="Вернуть"
          danger
          testId="payment-reject-dialog"
          ready={!!comment.trim()}
          onClose={() => setOpen(null)}
          onSubmit={async () => {
            await decidePayment(team.id, { decision: 'reject', comment: comment.trim() });
            onChanged();
          }}
        >
          <TextField value={comment} onChange={setComment} autoFocus>
            <Label>Причина</Label>
            <TextArea rows={3} className="rounded-xl" data-testid="payment-reject-comment" />
          </TextField>
        </FormDialog>
      )}
    </Panel>
  );
}
