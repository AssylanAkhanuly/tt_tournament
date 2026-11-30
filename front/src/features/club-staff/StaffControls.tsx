'use client';

/* Сотрудники клуба ✳ (30.11.2026, роль 23, flows/23 Э23.2): «Выдать доступ» — человек по почте или телефону
   (точное совпадение — перебирать людей системы руководитель не может), роль клуба, у тренера — команды;
   «Команды» у тренера; «Снять доступ» с подтверждением. Правила — на сервере, отказ — его текстом.
   HeroUI + Tailwind. */

import { AlertDialog, Button, Checkbox, CheckboxGroup, Input, Label, Modal, TextField, Tooltip, useOverlayState } from '@heroui/react';
import { UserMinus, UserPlus, Users } from 'lucide-react';
import { useState, type FormEvent } from 'react';

import {
  grantStaff, revokeStaff, STAFF_KINDS, updateCoachTeams, type Organization, type OrgTeam, type StaffKind, type StaffMember,
} from '@/entities/organization';
import { AlertSheet, ModalSheet } from '@/shared/ui/ModalSheet';
import { Picker } from '@/shared/ui/Picker';

/** Команды, к которым допускают тренера: текущих сезонов (завершённые — история). */
const current = (teams: OrgTeam[]) => teams.filter((t) => !t.seasonClosed);

function TeamChecks({ teams, value, onChange }: { teams: OrgTeam[]; value: string[]; onChange: (ids: string[]) => void }) {
  if (!teams.length) return <p className="m-0 text-[13px] text-neutral-500">Команд нет</p>;
  return (
    <CheckboxGroup aria-label="Команды" value={value} onChange={onChange} data-testid="staff-teams">
      <Label>Команды</Label>
      {teams.map((t) => (
        <Checkbox key={t.id} value={t.id} data-testid="staff-team" data-name={t.name}>
          <Checkbox.Content>
            <Checkbox.Control>
              <Checkbox.Indicator />
            </Checkbox.Control>
            <Label>
              {t.name} <span className="text-neutral-500">· {t.divisionName} · {t.seasonName}</span>
            </Label>
          </Checkbox.Content>
        </Checkbox>
      ))}
    </CheckboxGroup>
  );
}

export function GrantAccessDialog({ org, onDone }: { org: Organization; onDone: (org: Organization) => void }) {
  const state = useOverlayState();
  const [contact, setContact] = useState('');
  const [kind, setKind] = useState<StaffKind>('club_coach');
  const [teamIds, setTeamIds] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const next = await grantStaff(org.club.id, { contact: contact.trim(), kind, teamIds: kind === 'club_coach' ? teamIds : [] });
      state.close();
      setContact('');
      setTeamIds([]);
      onDone(next);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal state={state}>
      <Button size="sm" variant="primary" className="rounded-xl" data-testid="staff-grant-open">
        <UserPlus size={16} /> Выдать доступ
      </Button>
      <ModalSheet size="sm" testId="staff-grant">
        <Modal.CloseTrigger />
        <Modal.Header>
          <Modal.Heading className="text-lg font-semibold">Доступ к клубу</Modal.Heading>
        </Modal.Header>
        <form onSubmit={submit}>
          <Modal.Body className="flex flex-col gap-4">
            <TextField value={contact} onChange={setContact} isRequired>
              <Label>Почта или телефон</Label>
              <Input placeholder="name@mail.kz или +7 701 000 00 00" className="rounded-xl" data-testid="staff-contact" />
            </TextField>
            <Picker label="Роль" showLabel value={kind} options={STAFF_KINDS.map((k) => ({ id: k.id, label: k.label }))} onChange={(k) => setKind(k as StaffKind)} testId="staff-kind" />
            {kind === 'club_coach' && <TeamChecks teams={current(org.teams)} value={teamIds} onChange={setTeamIds} />}
            {error && <p className="m-0 text-[13px] text-red-600" data-testid="staff-error">{error}</p>}
          </Modal.Body>
          <Modal.Footer>
            <Button variant="tertiary" className="rounded-xl" onPress={state.close}>
              Отмена
            </Button>
            <Button type="submit" variant="primary" className="rounded-xl" isDisabled={!contact.trim() || busy} data-testid="staff-grant-submit">
              Выдать
            </Button>
          </Modal.Footer>
        </form>
      </ModalSheet>
    </Modal>
  );
}

export function CoachTeamsDialog({ org, member, onDone }: { org: Organization; member: StaffMember; onDone: (org: Organization) => void }) {
  const state = useOverlayState();
  const [teamIds, setTeamIds] = useState<string[]>(member.teams?.map((t) => t.id) ?? []);
  const [error, setError] = useState<string | null>(null);
  async function save() {
    setError(null);
    try {
      onDone(await updateCoachTeams(org.club.id, member.roleId, teamIds));
      state.close();
    } catch (err) {
      setError((err as Error).message);
    }
  }
  return (
    <Modal state={state}>
      <Tooltip>
        <Button isIconOnly size="sm" variant="ghost" className="rounded-xl" aria-label={'Команды: ' + member.user.name} data-testid="staff-teams-open">
          <Users size={16} />
        </Button>
        <Tooltip.Content>Команды тренера</Tooltip.Content>
      </Tooltip>
      <ModalSheet size="sm" testId="staff-teams-dialog">
        <Modal.CloseTrigger />
        <Modal.Header>
          <Modal.Heading className="text-lg font-semibold">{member.user.name}</Modal.Heading>
        </Modal.Header>
        <Modal.Body className="flex flex-col gap-4">
          <TeamChecks teams={current(org.teams)} value={teamIds} onChange={setTeamIds} />
          {error && <p className="m-0 text-[13px] text-red-600">{error}</p>}
        </Modal.Body>
        <Modal.Footer>
          <Button variant="tertiary" className="rounded-xl" onPress={state.close}>
            Отмена
          </Button>
          <Button variant="primary" className="rounded-xl" onPress={() => void save()} data-testid="staff-teams-save">
            Сохранить
          </Button>
        </Modal.Footer>
      </ModalSheet>
    </Modal>
  );
}

export function RevokeAccessButton({ clubId, member, onRevoked }: { clubId: string; member: StaffMember; onRevoked: () => void }) {
  const [error, setError] = useState<string | null>(null);
  async function revoke() {
    setError(null);
    try {
      await revokeStaff(clubId, member.roleId);
      onRevoked();
    } catch (err) {
      setError((err as Error).message);
    }
  }
  return (
    <span className="inline-flex items-center gap-2">
      {error && <span className="text-[12px] text-red-600">{error}</span>}
      <AlertDialog>
        <Tooltip>
          <Button isIconOnly size="sm" variant="ghost" className="rounded-xl text-red-600" aria-label={'Снять доступ: ' + member.user.name} data-testid="staff-revoke">
            <UserMinus size={16} />
          </Button>
          <Tooltip.Content>Снять доступ</Tooltip.Content>
        </Tooltip>
        <AlertSheet className="rounded-xl" testId="staff-revoke-confirm">
          <AlertDialog.Header>
            <AlertDialog.Icon status="danger" />
            <AlertDialog.Heading>Снять доступ?</AlertDialog.Heading>
          </AlertDialog.Header>
          <AlertDialog.Body>
            <p className="text-[14px]">{member.user.name} · {member.label}</p>
          </AlertDialog.Body>
          <AlertDialog.Footer>
            <Button slot="close" variant="tertiary" className="rounded-xl">
              Отмена
            </Button>
            <Button slot="close" variant="danger" className="rounded-xl" onPress={() => void revoke()} data-testid="staff-revoke-ok">
              Снять
            </Button>
          </AlertDialog.Footer>
        </AlertSheet>
      </AlertDialog>
    </span>
  );
}
