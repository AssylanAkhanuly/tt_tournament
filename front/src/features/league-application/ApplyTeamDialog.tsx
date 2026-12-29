'use client';

/* «Заявить команду» (LEAGUE.md «Заявка команды») — кабинет представителя, администратора и руководителя клуба.
   ✳ 29.12.2026 (просьба владельца продукта): по шагам, выбор — карточками: сезон с открытой регистрацией → категория → лига
   со взносом → команда (клуб, название, город, прошлый состав) → игроки платформы → чек. Шага, где выбирать не из чего (один
   сезон, одна категория, лига без взноса — нет чека), нет. Игроков и чек можно пропустить. Команда заводится черновиком на
   последнем шаге, вместе с игроками; нового игрока, официальных лиц и подачу — на странице команды. Открытых сезонов нет — кнопка неактивна. */

import { Button, Input, Label, Modal, TextField, useOverlayState } from '@heroui/react';
import { Plus } from 'lucide-react';
import { useState, type FormEvent } from 'react';

import { fetchDivisionCandidates, GENDER_LABEL, HOME_COUNTRY, money, registerTeam, uploadTeamReceipt, type LeagueGender, type LeaguePerson, type MyLeague } from '@/entities/league';
import { ChoiceCards } from '@/shared/ui/ChoiceCards';
import { FileDrop } from '@/shared/ui/FileDrop';
import { ModalSheet } from '@/shared/ui/ModalSheet';
import { Stepper } from '@/shared/ui/Stepper';

import { categoryPhoto, leaguePhoto, SEASON_PHOTO } from './photos';
import { PlaceFields, type Place } from './PlaceFields';
import { PlayersStep } from './PlayersStep';

const NONE = 'none';

type Props = { my: MyLeague; independent?: boolean; onCreated: (teamId: string) => void };
type Step = 'season' | 'gender' | 'division' | 'team' | 'players' | 'receipt';
const STEP_LABEL: Record<Step, string> = { season: 'Сезон', gender: 'Категория', division: 'Лига', team: 'Команда', players: 'Игроки', receipt: 'Чек' };

const dayOf = (iso: string) => iso.slice(0, 10).split('-').reverse().join('.');
const feeOf = (fee: string | null) => (fee === null ? undefined : Number(fee) ? `Взнос ${money(fee)}` : 'Без взноса');
/** Единственный вариант выбран сразу. */
const only = <T,>(list: T[]) => (list.length === 1 ? list[0] : undefined);

/** `independent` — человек представляет команду без клуба (`team_owner`) ✳ 29.12.2026. */
export function ApplyTeamDialog({ my, independent = false, onCreated }: Props) {
  // Команда уже заведена, а чек не загрузился: закрыли окно — открывается она.
  const [created, setCreated] = useState<string | null>(null);
  const finish = (id: string) => {
    setCreated(null);
    onCreated(id);
  };
  const state = useOverlayState({ onOpenChange: (open) => !open && created && finish(created) });
  return (
    <Modal state={state}>
      <Button variant="primary" size="sm" className="rounded-xl" isDisabled={!my.seasons.length || (!my.clubs.length && !independent)} data-testid="club-apply-open">
        <Plus size={16} /> Заявить команду
      </Button>
      <ModalSheet size="lg" className="rounded-xl sm:max-w-[min(64rem,calc(100vw-2rem))]" testId="club-apply">
        {/* Внутри окна: закрыли — выбранное забыто, следующая заявка начинается с первого шага. */}
        <ApplySteps
          my={my}
          independent={independent}
          created={created}
          onSaved={setCreated}
          onClose={state.close}
          onCreated={(id) => {
            state.close();
            finish(id);
          }}
        />
      </ModalSheet>
    </Modal>
  );
}

function ApplySteps({ my, independent, created, onSaved, onClose, onCreated }: Props & { created: string | null; onSaved: (id: string) => void; onClose: () => void }) {
  const [at, setAt] = useState(0);
  const [seasonId, setSeasonId] = useState<string | null>(null);
  const [genderId, setGenderId] = useState<LeagueGender | null>(null);
  const [divisionId, setDivisionId] = useState<string | null>(null);
  const [clubId, setClubId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [place, setPlace] = useState<Place>({ country: HOME_COUNTRY, city: '' });
  const [copyFrom, setCopyFrom] = useState(NONE);
  const [players, setPlayers] = useState<LeaguePerson[]>([]);
  const [receipt, setReceipt] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const season = my.seasons.find((s) => s.id === seasonId) ?? only(my.seasons);
  const genders = [...new Set((season?.divisions ?? []).map((d) => d.gender))].sort().reverse();
  const gender = genders.find((g) => g === genderId) ?? only(genders);
  const divisions = (season?.divisions ?? []).filter((d) => d.gender === gender).sort((a, b) => a.level - b.level);
  const division = divisions.find((d) => d.id === divisionId) ?? only(divisions);
  // Представитель заявляет команду без клуба и о клубе не спрашивается ✳ (29.12.2026): у ЕЛНТ клуб — не поле команды.
  const clubs = independent ? [] : my.clubs;
  const club = clubs.find((c) => c.id === clubId) ?? only(clubs) ?? null;
  // Состав берут у команды того же розыгрыша.
  const earlier = my.teams.filter((t) => t.gender === division?.gender && t.seasonId !== season?.id && t.membersCount > 0);

  // Категория зависит от сезона: пока он не выбран, шаг есть, если она нужна хотя бы в одном из них.
  const manyGenders = season ? genders.length > 1 : my.seasons.some((s) => new Set(s.divisions.map((d) => d.gender)).size > 1);
  const paid = !division || division.fee === null || Number(division.fee) > 0;
  const steps: Step[] = [...(my.seasons.length > 1 ? ['season' as const] : []), ...(manyGenders ? ['gender' as const] : []), 'division', 'team', 'players', ...(paid ? ['receipt' as const] : [])];
  const step = steps[Math.min(at, steps.length - 1)];
  const last = at >= steps.length - 1;
  const done: Record<Step, boolean> = { season: !!season, gender: !!gender, division: !!division, team: independent ? !!name.trim() : !!club, players: true, receipt: true };

  function go(i: number) {
    setError(null);
    setAt(i);
  }

  /** Игроки набраны под лигу: другая лига, сезон или категория — набираем заново. */
  function reset<T>(set: (v: T) => void) {
    return (v: T) => {
      set(v);
      setPlayers([]);
      setCopyFrom(NONE);
    };
  }

  async function copy(id: string) {
    setCopyFrom(id);
    setPlayers([]);
    setError(null);
    if (id === NONE) return;
    setBusy(true);
    try {
      setPlayers((await fetchDivisionCandidates(division!.id, { clubId: club?.id, from: id })).slice(0, my.squad.max));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!done[step] || busy) return;
    if (!last) return go(at + 1);
    setBusy(true);
    setError(null);
    try {
      const id = created ?? (await registerTeam(division!.id, club?.id ?? null, name.trim(), { ...place, players: players.map((p) => p.id), copyFrom: copyFrom === NONE ? '' : copyFrom })).id;
      if (paid && receipt) {
        onSaved(id);
        await uploadTeamReceipt(id, receipt);
      }
      onCreated(id);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <>
      <Modal.Header>
        <Modal.Heading className="text-lg font-semibold">Заявка команды</Modal.Heading>
      </Modal.Header>
      <form onSubmit={submit}>
        <Modal.Body className="flex flex-col gap-6 pt-3 sm:flex-[1_1_29rem]">
          <div className={'mx-auto w-full shrink-0 ' + (steps.length > 3 ? 'max-w-lg' : 'max-w-sm')}>
            <Stepper steps={steps.map((s) => STEP_LABEL[s])} current={steps.indexOf(step)} onPick={created ? undefined : go} testId="club-apply-steps" />
          </div>
          {step === 'season' && (
            <ChoiceCards
              label="Сезон"
              value={season?.id ?? null}
              options={my.seasons.map((s) => ({ id: s.id, label: s.name, note: s.registrationUntil ? `Заявки до ${dayOf(s.registrationUntil)}` : undefined, photo: SEASON_PHOTO }))}
              onPick={reset(setSeasonId)}
              testId="club-apply-season"
            />
          )}
          {step === 'gender' && (
            <ChoiceCards
              label="Категория"
              value={gender ?? null}
              options={genders.map((g) => ({ id: g, label: GENDER_LABEL[g], photo: categoryPhoto(g) }))}
              onPick={reset((g: string) => setGenderId(g as LeagueGender))}
              testId="club-apply-gender"
            />
          )}
          {step === 'division' && (
            <ChoiceCards
              label="Лига"
              value={division?.id ?? null}
              options={divisions.map((d, i) => ({ id: d.id, label: d.name, note: feeOf(d.fee), photo: leaguePhoto(d.gender, i) }))}
              onPick={reset(setDivisionId)}
              testId="club-apply-division"
            />
          )}
          {step === 'team' && (
            <>
              {clubs.length > 1 && (
                <ChoiceCards
                  label="Клуб"
                  value={club?.id ?? null}
                  options={clubs.map((c) => ({ id: c.id, label: c.name }))}
                  onPick={setClubId}
                  testId="club-apply-club"
                />
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField value={name} onChange={setName} className="sm:col-span-2">
                  <Label>Название команды</Label>
                  <Input placeholder={club?.name} className="rounded-xl" data-testid="club-apply-name" />
                </TextField>
                <PlaceFields value={place} onChange={setPlace} testId="club-apply" />
              </div>
              {earlier.length > 0 && (
                <div className="flex flex-col gap-2">
                  <span className="text-sm font-medium text-sky-950">Состав</span>
                  <ChoiceCards
                    label="Состав"
                    value={earlier.some((t) => t.id === copyFrom) ? copyFrom : NONE}
                    options={[
                      { id: NONE, label: 'Набрать заново' },
                      ...earlier.map((t) => ({ id: t.id, label: t.name, note: `${t.seasonName} · игроков: ${t.membersCount}` })),
                    ]}
                    onPick={(id) => void copy(id)}
                    testId="club-apply-copy"
                  />
                </div>
              )}
            </>
          )}
          {step === 'players' && division && <PlayersStep divisionId={division.id} clubId={club?.id} max={my.squad.max} picked={players} onChange={setPlayers} />}
          {step === 'receipt' && <FileDrop label="Чек об оплате" file={receipt} onPick={setReceipt} testId="club-apply-receipt" />}
          {error && (
            <p role="alert" className="m-0 text-[13px] text-red-600" data-testid="club-apply-error">
              {error}
            </p>
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button variant="tertiary" className="rounded-xl" onPress={at && !created ? () => go(at - 1) : onClose} data-testid="club-apply-back">
            {created ? 'Закрыть' : at ? 'Назад' : 'Отмена'}
          </Button>
          <Button type="submit" variant="primary" className="rounded-xl" isDisabled={!done[step] || busy} data-testid="club-apply-next">
            {created ? 'Загрузить чек' : last ? 'Создать заявку' : 'Далее'}
          </Button>
        </Modal.Footer>
      </form>
    </>
  );
}
