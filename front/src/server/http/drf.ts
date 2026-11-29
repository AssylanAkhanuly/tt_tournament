/* Ответы в том виде, в каком их отдавал DRF ✳ (29.11.2026, MIGRATION.md): фронт и приложение
   читают их как есть, и перенос ручки не должен менять ни байта в контракте.

   - ошибки проверки — `{поле: ["текст"]}`, у вложенных объектов — вложенный объект;
   - дата-время — ISO 8601 в часовом поясе проекта (`TIME_ZONE = "Asia/Almaty"`), с микросекундами,
     если они не нули: так их печатал Python (`datetime.isoformat()`). */

export type FieldErrors = { [field: string]: string[] | FieldErrors };

export const json = (body: unknown, init: ResponseInit = {}) =>
  new Response(JSON.stringify(body), {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init.headers as Record<string, string> | undefined) },
  });

export const PROJECT_TZ = 'Asia/Almaty';

/** Смещение пояса в минутах в данный момент (через Intl: таблица поясов, а не число в коде — Алматы
 *  меняла смещение в 2024-м). */
function offsetMinutes(date: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(date);
  const get = (type: string) => Number(parts.find((p) => p.type === type)!.value);
  const local = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  return Math.round((local - Math.floor(date.getTime() / 1000) * 1000) / 60000);
}

const pad = (n: number, w = 2) => String(Math.abs(n)).padStart(w, '0');

/** Строка `timestamptz` из Postgres («2026-11-29 15:40:00.123456+00») → ISO DRF в поясе проекта. */
export function isoDateTime(value: string | null, timeZone = PROJECT_TZ): string | null {
  if (value === null) return null;
  const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})(?:\.(\d+))?([+-]\d{2})(?::?(\d{2}))?$/.exec(value);
  if (!m) throw new Error(`Unexpected timestamp: ${value}`);
  const [, day, time, frac = '', oh, om = '00'] = m;
  const date = new Date(`${day}T${time}${oh}:${om}`);
  const micro = (frac + '000000').slice(0, 6);
  const off = offsetMinutes(date, timeZone);
  const local = new Date(date.getTime() + off * 60000);
  const sign = off < 0 ? '-' : '+';
  const stamp =
    `${local.getUTCFullYear()}-${pad(local.getUTCMonth() + 1)}-${pad(local.getUTCDate())}` +
    `T${pad(local.getUTCHours())}:${pad(local.getUTCMinutes())}:${pad(local.getUTCSeconds())}` +
    (micro === '000000' ? '' : `.${micro}`);
  return `${stamp}${sign}${pad(Math.trunc(off / 60))}:${pad(off % 60)}`;
}

/** Тело запроса как JSON; ошибка разбора — 400 в форме DRF. */
export async function readJson(request: Request): Promise<{ ok: true; data: unknown } | { ok: false; response: Response }> {
  try {
    return { ok: true, data: await request.json() };
  } catch (error) {
    return { ok: false, response: json({ detail: `JSON parse error - ${(error as Error).message}` }, { status: 400 }) };
  }
}

/** Тело запроса как `request.data` DRF: JSON или форма; пустое или битое тело — пустой объект. */
export async function readData(request: Request): Promise<Record<string, unknown>> {
  const type = request.headers.get('content-type') ?? '';
  try {
    if (type.includes('application/json')) {
      const text = await request.text();
      const data = text ? JSON.parse(text) : {};
      return data && typeof data === 'object' && !Array.isArray(data) ? data : {};
    }
    if (type.includes('form')) return Object.fromEntries((await request.formData()).entries());
  } catch {
    return {};
  }
  return {};
}

/** `get_object_or_404` под DRF. */
export const notFound = () => json({ detail: 'Не найдено.' }, { status: 404 });

export const noContent = () => new Response(null, { status: 204 });

export const isUuid = (v: string) => /^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i.test(v);

/** Целое из адреса (`<int:…>`), иначе `null`. */
export const intParam = (v: string) => (/^\d+$/.test(v) ? Number(v) : null);
