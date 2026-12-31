const DAY = 86_400_000;

/** «0.10.0» «0.9.2» dan yangi. Tushunarsiz yozuv — yangi emas. */
export function isNewer(candidate: unknown, current: unknown): boolean {
  const parts = (value: unknown) => (typeof value === 'string' && /^\d+(\.\d+)*$/.test(value) ? value.split('.').map(Number) : null);
  const a = parts(candidate), b = parts(current);
  if (!a || !b) return false;
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) > (b[i] ?? 0);
  }
  return false;
}

/** Talaba oynani yopgan bo'lsa, bir kundan keyin yana so'raladi. Telefon soati orqaga surilgan bo'lsa ham qotib qolmaydi. */
export function mayOffer(last: number, now: number): boolean {
  return last > now || now - last >= DAY;
}
