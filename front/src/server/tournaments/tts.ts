import 'server-only';

import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { db } from '../db/client';
import { withLogin } from '../auth/session';
import { mediaPath } from '../files/storage';
import { json, notFound, readData } from '../http/drf';
import { pyInt } from '../http/py';
import { canManage } from './core';
import { tournamentRow } from './wire';

/* Объявление стола голосом ✳ (перенос ElevenLabsVoicesView и TableCallTTSView — 29.11.2026): «Иванов и
   Петров, стол 3.» через ElevenLabs. Ключ — `ELABS_KEY` в окружении; готовые файлы кешируются в
   `MEDIA_ROOT/tts_cache` по хэшу текста, голоса и модели — одна фраза не оплачивается дважды. */

const apiKey = () => (process.env.ELABS_KEY ?? '').trim();
const modelId = () => (process.env.ELABS_MODEL_ID ?? '').trim() || 'eleven_flash_v2_5';
const defaultVoice = () => (process.env.ELABS_VOICE_ID ?? 'pNInz6obpgDQGcFmaJgB').trim();

const NO_KEY = () => json({ detail: 'ELABS_KEY is not configured on the backend.' }, { status: 503 });

class Invalid extends Error {}

function cleanName(value: unknown) {
  const name = String(value ?? '').trim().split(/\s+/).filter(Boolean).join(' ');
  if (!name) throw new Invalid('Player name is required.');
  return [...name].slice(0, 80).join('');
}

function cleanVoice(value: unknown) {
  const id = String(value ?? '').trim();
  if (!id) throw new Invalid('ElevenLabs voice id is required.');
  if (id.length > 128 || !/^[A-Za-z0-9_-]+$/.test(id)) throw new Invalid('Invalid ElevenLabs voice id.');
  return id;
}

/** Ответ ElevenLabs с ошибкой → 502 с её текстом. */
async function upstreamError(r: Response | null) {
  let detail = 'ElevenLabs request failed.';
  if (r) {
    const body = await r.text().catch(() => '');
    try {
      const parsed = body ? JSON.parse(body) : {};
      const raw = parsed?.detail;
      if (raw && typeof raw === 'object') detail = raw.message || detail;
      else if (typeof raw === 'string') detail = raw;
    } catch {
      if (body) detail = body.slice(0, 240);
    }
  }
  return json({ detail }, { status: 502 });
}

type PkCtx = { params: Promise<{ pk: string }> };

async function organizer(ctx: PkCtx, user: Parameters<typeof canManage>[1]) {
  const t = await tournamentRow(db(), (await ctx.params).pk);
  if (!t) return notFound();
  if (!(await canManage(db(), user, t))) return json({ detail: 'Нет прав.' }, { status: 403 });
  return null;
}

/** GET /api/tournaments/<pk>/tts/voices/ */
export const voicesRoute = withLogin(async (_request, ctx: PkCtx, user) => {
  const refused = await organizer(ctx, user);
  if (refused) return refused;
  const key = apiKey();
  if (!key) return NO_KEY();
  let payload: { voices?: Record<string, unknown>[] };
  try {
    const r = await fetch('https://api.elevenlabs.io/v2/voices?page_size=100&include_total_count=false', { headers: { 'xi-api-key': key }, signal: AbortSignal.timeout(10_000) });
    if (!r.ok) return upstreamError(r);
    payload = await r.json();
  } catch {
    return upstreamError(null);
  }
  const voices = (payload.voices ?? []).map((v) => ({
    voice_id: v.voice_id ?? null, name: v.name ?? null, category: v.category ?? null, description: v.description ?? null,
    labels: v.labels || {}, preview_url: v.preview_url ?? null, verified_languages: v.verified_languages || [],
  }));
  return json({ voices: voices.filter((v) => v.voice_id && v.name), default_voice_id: defaultVoice(), model_id: modelId() });
});

const audio = (bytes: ArrayBuffer, cache: 'HIT' | 'MISS') =>
  new Response(bytes, { headers: { 'Content-Type': 'audio/mpeg', 'Cache-Control': 'private, max-age=86400', 'X-TTS-Cache': cache } });

/** Ключ кеша — как у Django: sha256 от `json.dumps(…, sort_keys=True, ensure_ascii=False)` — тот же файл. */
const cacheKey = (model: string, text: string, voice: string) => {
  const s = JSON.stringify;
  return createHash('sha256').update(`{"model_id": ${s(model)}, "text": ${s(text)}, "v": 1, "voice_id": ${s(voice)}}`, 'utf8').digest('hex');
};

/** POST /api/tournaments/<pk>/tts/table-call/ {player1, player2, table_number, voice_id?} → mp3. */
export const tableCallRoute = withLogin(async (request, ctx: PkCtx, user) => {
  const refused = await organizer(ctx, user);
  if (refused) return refused;
  const key = apiKey();
  if (!key) return NO_KEY();
  const d = await readData(request);
  let p1: string, p2: string, table: number, voice: string;
  try {
    p1 = cleanName(d.player1);
    p2 = cleanName(d.player2);
    try { table = pyInt(d.table_number); } catch (e) { throw new Invalid((e as Error).message); }
    if (table < 1) throw new Invalid('Table number must be positive.');
    voice = cleanVoice(d.voice_id || defaultVoice());
  } catch (e) {
    if (e instanceof Invalid) return json({ detail: e.message }, { status: 400 });
    throw e;
  }
  const model = modelId();
  const text = `${p1} и ${p2}, стол ${table}.`;
  const file = mediaPath(`tts_cache/${cacheKey(model, text, voice)}.mp3`)!;
  try {
    return audio(Uint8Array.from(await readFile(file)).buffer, 'HIT');
  } catch {
    // нет в кеше — запросить
  }
  let bytes: ArrayBuffer;
  try {
    const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=mp3_44100_128`, {
      method: 'POST',
      headers: { Accept: 'audio/mpeg', 'Content-Type': 'application/json', 'xi-api-key': key },
      body: JSON.stringify({
        text, model_id: model, language_code: 'ru',
        voice_settings: { stability: 0.55, similarity_boost: 0.8, style: 0.15, use_speaker_boost: true, speed: 0.98 },
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!r.ok) return upstreamError(r);
    bytes = await r.arrayBuffer();
  } catch {
    return upstreamError(null);
  }
  try {
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, new Uint8Array(bytes));
  } catch {
    // кеш не записался (файловая система только для чтения) — звук всё равно отдаём
  }
  return audio(bytes, 'MISS');
});
