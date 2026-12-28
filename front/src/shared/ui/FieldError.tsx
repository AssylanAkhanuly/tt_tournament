/* Ошибка под полем формы — текстом сервера. Отступ рассчитан на форму с `gap-3`. */

export function FieldError({ text, testId }: { text?: string; testId?: string }) {
  return text ? (
    <span className="-mt-2 text-[0.75rem] leading-snug text-red-600" data-testid={testId}>
      {text}
    </span>
  ) : null;
}
