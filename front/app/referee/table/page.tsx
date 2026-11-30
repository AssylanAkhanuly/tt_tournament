/* «Мой стол» снят ✳ (01.12.2026, решение владельца продукта): матч стола — на главной судьи. Старый адрес ведёт туда. */
import { redirect } from 'next/navigation';

export default function Page() {
  redirect('/referee');
}
