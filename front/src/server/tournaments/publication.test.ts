import { describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { getOrCreateProfile } from '../rating/services';
import { withTestDatabase } from '../testing/db';
import { grant, makeUser } from '../testing/factories';
import { callJson } from '../testing/http';
import { RATING_TABLES, tournament } from '../testing/rating';
import { AdmissionError, apply, singly } from './admission';
import * as core from './core';
import { changesBetween, snapshotOf } from './publication';

/* Публикация турнира и её версии ✳ (30.11.2026, решение владельца продукта; publication.ts, TZ.md §4.3). */

withTestDatabase([...RATING_TABLES, 'tournaments_tournamenttable', 'clubs_club', 'clubs_clubtable', 'tournaments_tournamenttemplate']);

const START = '2026-12-15T05:00:00Z';

async function world() {
  const chair = await makeUser({ name: 'Председатель', roles: ['gsk_chairman'] });
  const athlete = await makeUser({ name: 'Спортсмен', roles: ['player'] });
  const referee = await makeUser({ name: 'Судья', roles: ['referee'] });
  const created = await callJson(core.createRoute, { user: chair.id, body: { name: 'Кубок черновик', starts_at: START, format: 'single_elimination' } });
  expect(created.status).toBe(201);
  const pk = created.data.id as string;
  const as = (who: string | undefined) => ({
    list: async () => ((await callJson(core.listRoute, { user: who })).data as { id: string; name: string }[]).find((t) => t.id === pk),
    detail: () => callJson(core.detailRoute, { user: who, params: { pk } }),
    publish: (note?: string) => callJson(core.publishRoute, { user: who, method: 'POST', body: note ? { note } : {}, params: { pk } }),
    versions: () => callJson(core.publicationsRoute, { user: who, params: { pk } }),
    edit: (body: Record<string, unknown>) => callJson(core.updateRoute, { user: who, method: 'PATCH', body, params: { pk } }),
  });
  return { chair, athlete, referee, pk, gsk: as(chair.id), player: as(athlete.id), judge: as(referee.id), guest: as(undefined) };
}

describe('a new tournament is a draft', () => {
  it('the organiser sees it; a referee, an athlete and a guest do not (08.12.2026)', async () => {
    const w = await world();
    const mine = await w.gsk.detail();
    expect(mine.data.publication).toBeNull();
    expect(mine.data.has_unpublished_changes).toBe(true);
    expect(mine.data.can_publish).toBe(true);
    expect((await w.gsk.list())?.name).toBe('Кубок черновик');
    expect(await w.judge.list()).toBeUndefined();
    expect((await w.judge.detail()).status).toBe(404);
    expect(await w.player.list()).toBeUndefined();
    expect((await w.player.detail()).status).toBe(404);
    expect((await w.guest.detail()).status).toBe(404);
    expect((await w.player.versions()).status).toBe(404);
  });

  it('only those who edit the details may publish', async () => {
    const w = await world();
    expect((await w.player.publish()).status).toBe(403);
    expect((await w.judge.publish()).status).toBe(403);
    expect((await w.guest.publish()).status).toBe(401);
  });
});

describe('publishing and versions', () => {
  it('the first publication opens the tournament to everyone as version 1', async () => {
    const w = await world();
    const r = await w.gsk.publish('Положение утверждено');
    expect(r.status).toBe(201);
    expect(r.data.draft).toBe(false);
    expect(r.data.versions).toHaveLength(1);
    expect(r.data.versions[0]).toMatchObject({ version: 1, first: true, note: 'Положение утверждено', published_by: 'Председатель' });
    expect(r.data.versions[0].changes.map((c: { field: string }) => c.field)).toContain('name');
    expect(r.data.pending).toEqual([]);
    const seen = await w.player.detail();
    expect(seen.status).toBe(200);
    expect(seen.data.publication.version).toBe(1);
    expect(seen.data.has_unpublished_changes).toBeNull();
    expect(seen.data.can_publish).toBe(false);
  });

  it('`?published=1` shows an editor what a viewer sees: no drafts, no pending edits', async () => {
    const w = await world();
    const asViewer = async () => ((await callJson(core.listRoute, { user: w.chair.id, url: 'http://test/api/tournaments/?published=1' })).data as { id: string; name: string; has_unpublished_changes: boolean | null; can_publish: boolean }[]).find((t) => t.id === w.pk);
    expect(await asViewer()).toBeUndefined();
    await w.gsk.publish();
    await w.gsk.edit({ name: 'Кубок РК' });
    expect(await asViewer()).toMatchObject({ name: 'Кубок черновик', has_unpublished_changes: null, can_publish: false });
    expect((await w.gsk.list())?.name).toBe('Кубок РК');
  });

  it('an edit after publishing waits: viewers see the published version until the next publish', async () => {
    const w = await world();
    await w.gsk.publish();
    expect((await w.gsk.edit({ name: 'Кубок РК', ends_at: '2026-12-17' })).status).toBe(200);

    expect((await w.gsk.detail()).data).toMatchObject({ name: 'Кубок РК', has_unpublished_changes: true });
    expect((await w.player.detail()).data).toMatchObject({ name: 'Кубок черновик', ends_at: null });
    expect((await w.player.list())?.name).toBe('Кубок черновик');
    const pending = (await w.gsk.versions()).data.pending;
    expect(pending).toEqual([
      { field: 'name', before: 'Кубок черновик', after: 'Кубок РК' },
      { field: 'ends_at', before: null, after: '2026-12-17' },
    ]);
    expect((await w.player.versions()).data.pending).toBeNull();

    const again = await w.gsk.publish();
    expect(again.status).toBe(201);
    expect(again.data.versions.map((v: { version: number }) => v.version)).toEqual([2, 1]);
    expect(again.data.versions[0].changes).toEqual(pending);
    expect((await w.player.detail()).data).toMatchObject({ name: 'Кубок РК', ends_at: '2026-12-17', publication: { version: 2 } });
    expect((await w.gsk.detail()).data.has_unpublished_changes).toBe(false);
  });

  it('publishing without changes is refused', async () => {
    const w = await world();
    await w.gsk.publish();
    const r = await w.gsk.publish();
    expect(r.status).toBe(400);
    expect(r.data.detail).toMatch(/не менялись/);
  });

  it('the tournament\'s chief referee publishes their own tournament', async () => {
    const w = await world();
    const chief = await makeUser({ name: 'Главный судья', roles: ['referee'] });
    await grant(chief.id, 'chief_referee', 'tournament', w.pk);
    expect((await callJson(core.publishRoute, { user: chief.id, method: 'POST', body: {}, params: { pk: w.pk } })).status).toBe(201);
  });
});

describe('publishing from the calendar', () => {
  const pending = (who?: string) => callJson(core.calendarPendingRoute, { user: who });
  const publishAll = (who: string, body: Record<string, unknown> = {}) => callJson(core.calendarPublishRoute, { user: who, method: 'POST', body });
  const ids = (r: { data: unknown }) => (r.data as { id: string }[]).map((t) => t.id);

  it('lists drafts and edited tournaments of the editor, not the published ones', async () => {
    const w = await world();
    const first = await pending(w.chair.id);
    expect(ids(first)).toContain(w.pk);
    expect((first.data as { id: string; draft: boolean }[]).find((t) => t.id === w.pk)?.draft).toBe(true);
    await w.gsk.publish();
    expect(ids(await pending(w.chair.id))).not.toContain(w.pk);
    await w.gsk.edit({ name: 'Кубок РК' });
    const changed = (await pending(w.chair.id)).data as { id: string; draft: boolean; changes: { field: string }[] }[];
    const row = changed.find((t) => t.id === w.pk)!;
    expect(row.draft).toBe(false);
    expect(row.changes.map((c) => c.field)).toEqual(['name']);
  });

  it('one press publishes every pending tournament, each as its next version', async () => {
    const w = await world();
    const other = await callJson(core.createRoute, { user: w.chair.id, body: { name: 'Второй черновик', starts_at: START, format: 'single_elimination' } });
    const r = await publishAll(w.chair.id, { note: 'Календарь декабря' });
    expect(r.status).toBe(201);
    expect(r.data.published).toBeGreaterThanOrEqual(2);
    expect(r.data.pending).toEqual([]);
    expect((await w.player.list())?.name).toBe('Кубок черновик');
    const versions = (await callJson(core.publicationsRoute, { user: w.chair.id, params: { pk: other.data.id } })).data.versions;
    expect(versions[0]).toMatchObject({ version: 1, note: 'Календарь декабря' });
  });

  it('only the chosen ones when ids are given; nothing pending is refused', async () => {
    const w = await world();
    const other = await callJson(core.createRoute, { user: w.chair.id, body: { name: 'Второй черновик', starts_at: START, format: 'single_elimination' } });
    expect((await publishAll(w.chair.id, { ids: [w.pk] })).data.published).toBe(1);
    expect(ids(await pending(w.chair.id))).toContain(other.data.id);
    await publishAll(w.chair.id);
    const r = await publishAll(w.chair.id);
    expect(r.status).toBe(400);
  });

  it('others have nothing to publish and a guest is turned away', async () => {
    const w = await world();
    expect(ids(await pending(w.athlete.id))).not.toContain(w.pk);
    expect(ids(await pending(w.referee.id))).not.toContain(w.pk);
    expect((await publishAll(w.athlete.id)).status).toBe(400);
    expect((await pending()).status).toBe(401);
  });
});

describe('applications follow the published version', () => {
  async function entrant(sex: 'm' | 'f') {
    const u = await makeUser({ name: 'Заявитель', roles: ['player'] });
    await getOrCreateProfile(db(), u.id, { sex, region: 'Алматы', birthYear: 2000, birthDate: '2000-01-01' });
    return u;
  }

  it('a draft takes no applications', async () => {
    const chair = await makeUser({ roles: ['gsk_chairman'] });
    const t = await tournament(chair.id, { status: 'open', playerRecruitmentOpen: true, applicantKinds: ['self'] }, { draft: true });
    const u = await entrant('m');
    await expect(apply(db(), t, u, 'self', singly([u]))).rejects.toThrow(AdmissionError);
    await expect(apply(db(), t, u, 'self', singly([u]))).rejects.toThrow(/не опубликован/);
  });

  it('an unpublished change of admission conditions does not apply yet', async () => {
    const chair = await makeUser({ roles: ['gsk_chairman'] });
    const t = await tournament(chair.id, { status: 'open', playerRecruitmentOpen: true, applicantKinds: ['self'], sex: 'f' });
    expect((await callJson(core.updateRoute, { user: chair.id, method: 'PATCH', body: { sex: '' }, params: { pk: t.id } })).status).toBe(200);
    const man = await entrant('m');
    // Опубликовано «женщины» — мужчина не проходит, хотя в черновике пол уже снят.
    await expect(apply(db(), t, man, 'self', singly([man]))).rejects.toThrow(AdmissionError);
    expect((await callJson(core.publishRoute, { user: chair.id, method: 'POST', body: {}, params: { pk: t.id } })).status).toBe(201);
    expect(await apply(db(), t, man, 'self', singly([man]))).toHaveLength(1);
  });
});

describe('snapshot', () => {
  it('lists only changed fields, in the order of the details', () => {
    const base = { name: 'А', sex: '', applicant_kinds: ['self'] };
    expect(changesBetween(base, { ...base, applicant_kinds: ['self'] })).toEqual([]);
    expect(changesBetween(base, { ...base, sex: 'f', name: 'Б' })).toEqual([
      { field: 'name', before: 'А', after: 'Б' },
      { field: 'sex', before: '', after: 'f' },
    ]);
  });

  it('the start time is stored in UTC, whatever the offset it came with', async () => {
    const chair = await makeUser({ roles: ['gsk_chairman'] });
    const t = await tournament(chair.id, { startsAt: '2026-12-15 10:00:00+05' }, { draft: true });
    expect(snapshotOf(t).starts_at).toBe('2026-12-15T05:00:00.000Z');
  });
});
