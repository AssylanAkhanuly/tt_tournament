/* Форма регистрации спортсмена для тестов ✳ (20.12.2026): все поля заполнены верно, `fields` их перебивает. */

/** Однопиксельный PNG. */
export const PNG = new Uint8Array(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'));

export function signupForm(fields: Record<string, string | File> = {}): FormData {
  const form = new FormData();
  const all: Record<string, string | File> = {
    as: 'player', name: 'Иванов Иван', email: 'ivan@fnt.kz', password: 'Ivan-2026!', confirm_password: 'Ivan-2026!', consent: 'true', truthful: 'true',
    birth_date: '2008-03-14', sex: 'm', region: 'Алматы', identity: new File([PNG as BlobPart], 'Иванов Иван.png', { type: 'image/png' }), ...fields,
  };
  for (const [k, v] of Object.entries(all)) form.set(k, v);
  return form;
}
