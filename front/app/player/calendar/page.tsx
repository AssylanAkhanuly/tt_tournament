/* Календаря у спортсмена нет ✳ (30.11.2026, решение владельца продукта): старый адрес ведёт на главную. */

import { redirect } from 'next/navigation';

export default function Page() {
  redirect('/player/home');
}
