const DAY = 86_400_000;

/** Talaba oynani yopgan bo'lsa, bir kundan keyin yana so'raladi. Telefon soati orqaga surilgan bo'lsa ham qotib qolmaydi. */
export function mayOffer(last: number, now: number): boolean {
  return last > now || now - last >= DAY;
}
