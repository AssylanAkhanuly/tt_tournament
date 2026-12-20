/* Форма регистрации спортсмена для тестов ✳ (20.12.2026): все поля заполнены верно, `fields` их перебивает. */

/** Однопиксельный PNG. */
export const PNG = new Uint8Array(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'));

/** Телефон из почты: у каждой учётки проверки свой, а одна и та же почта даёт тот же номер. */
const phoneOf = (email: string) => '+7' + String([...email.toLowerCase()].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 1e10, 7)).padStart(10, '0');

export function signupForm(fields: Record<string, string | File> = {}): FormData {
  const form = new FormData();
  const email = typeof fields.email === 'string' ? fields.email : 'ivan@fnt.kz';
  const all: Record<string, string | File> = {
    as: 'player', name: 'Иванов Иван', email: 'ivan@fnt.kz', phone: phoneOf(email), password: 'Ivan-2026!', confirm_password: 'Ivan-2026!', consent: 'true', truthful: 'true',
    birth_date: '2008-03-14', sex: 'm', region: 'Алматы', identity: new File([PNG as BlobPart], 'Иванов Иван.png', { type: 'image/png' }), ...fields,
  };
  for (const [k, v] of Object.entries(all)) form.set(k, v);
  return form;
}
