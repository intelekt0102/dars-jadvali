// Sof hisob-kitob: vaqt, keyingi dars, eslatmalar rejasi. Telefon funksiyalariga bog'liq emas (alohida sinaladi).
import type { Texts } from './texts';
import type { Change, Day, Lang, Lesson, Settings, Site, State } from './types';

const MINUTE = 60_000;
const LESSON_PREFIX = 'r:';
const TASK_PREFIX = 't:';
const LATE_MINUTES = 30; // Android batareya tejashda eslatmani shuncha kechiktirishi mumkin
export const TEST_ID = 'test'; // «Eslatmani sinab ko'rish»: qayta rejalash uni o'chirmaydi
export const STARTED_MINUTES = 75; // tugash vaqti noma'lum dars shuncha vaqt «boshlangan» deb ko'rsatiladi
const MAX_PLANNED = 50; // iOS bir vaqtda 64 tadan ortiq eslatmani saqlamaydi

// Hamma darslar Toshkent vaqtida (UTC+5, yozgi vaqt yo'q): telefon boshqa mintaqada bo'lsa ham kun to'g'ri chiqadi
export function dayKey(moment: number): string {
  return new Date(moment + 5 * 60 * MINUTE).toISOString().slice(0, 10);
}

export function shiftDay(key: string, days: number): string {
  return new Date(Date.parse(key + 'T00:00:00Z') + days * 86_400_000).toISOString().slice(0, 10);
}

export function weekday(key: string): number {
  return (new Date(key + 'T00:00:00Z').getUTCDay() + 6) % 7;
}

export function mondayOf(key: string): string {
  return shiftDay(key, -weekday(key));
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / 86_400_000);
}

export function clock(iso: string): string {
  return new Date(Date.parse(iso) + 5 * 60 * MINUTE).toISOString().slice(11, 16);
}

export function dateText(key: string, t: Texts): string {
  return t.date(Number(key.slice(8)), t.months[Number(key.slice(5, 7)) - 1]);
}

export function rangeText(from: string, to: string, t: Texts): string {
  const month = (key: string) => t.months[Number(key.slice(5, 7)) - 1];
  return from === to ? dateText(from, t) : t.range(Number(from.slice(8)), month(from), Number(to.slice(8)), month(to));
}

/**
 * O'tiladigan darslar. Dam olish kunini faqat o'zbek platformasi belgilaydi: u kuni rus platformasining darslari
 * o'z vaqtida bo'laveradi (eslatmasi, kartasi va vidjeti ham).
 */
export function heldLessons(day: Day): Lesson[] {
  return day.holiday === null ? day.lessons : day.lessons.filter((lesson) => lesson.site !== 'uz');
}

/** Sayt manzilini server beradi (o'zgarsa, ilovani yangilash shart emas); eski server bermasa — ma'lum manzil. */
export function siteLink(state: State, site: Site, lang: Lang): string {
  const link = state.sites.find((item) => item.site === site)?.link;
  if (link && /^https:\/\/[^/]/.test(link)) return link;
  return site === 'uz' ? `https://uz.do-kazankiu.ru/${lang}/profile/my-online-lessons` : 'https://do-kazankiu.ru/my/';
}

function timed(days: Day[]): (Lesson & { start: string })[] {
  return days
    .flatMap(heldLessons)
    .filter((lesson): lesson is Lesson & { start: string } => !!lesson.start)
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
}

/** Katta kartadagi dars: hozir boshlangan (bo'lsa) yoki keyingisi. */
export function focusLesson(days: Day[], now: number): { lesson: Lesson & { start: string }; started: boolean } | null {
  const lessons = timed(days);
  const running = lessons.filter((lesson) => {
    const start = Date.parse(lesson.start);
    const end = lesson.end ? Date.parse(lesson.end) : start + STARTED_MINUTES * MINUTE;
    return start <= now && now < end;
  });

  if (running.length) return { lesson: running[running.length - 1], started: true };

  const next = lessons.find((lesson) => Date.parse(lesson.start) > now);
  return next ? { lesson: next, started: false } : null;
}

export function changeLines(change: Change, t: Texts): string[] {
  return [
    ...(change.holiday !== null ? [t.siteUz + " · " + t.changeHoliday(change.holiday)] : []),
    ...change.moved.map((item) => t.changeMoved(item.title, item.from, item.time)),
    ...(change.changed ?? []).map((item) => (item.teacher
      ? t.changeTeacher(item.title, item.time, item.from, item.teacher) : t.changeReplaced(item.title, item.time, item.from))),
    ...change.added.map((item) => t.changeAdded(item.title, item.time)),
    ...change.removed.map((item) => t.changeRemoved(item.title, item.time)),
  ];
}

export function dayTitle(key: string, today: string, t: Texts): string {
  if (key === today) return t.today;
  if (key === shiftDay(today, 1)) return t.tomorrow;
  return `${t.days[weekday(key)]}, ${dateText(key, t)}`;
}

export function changeText(changes: Change[], now: number, t: Texts): string {
  const today = dayKey(now);
  return changes
    .filter((change) => change.day >= today)
    .map((change) => `${dayTitle(change.day, today, t)}: ${changeLines(change, t).join('; ')}`)
    .join('\n');
}

export type Planned = { at: number; title: string; body: string; task?: boolean };

/** Shu vaqtdan keyingi eslatmalar hisobga olinadi: vaqti hozirgina kelgani hali Android navbatida turgan bo'lishi mumkin. */
export const planSince = (now: number) => now - LATE_MINUTES * MINUTE;

/** Eng yaqin `limit` ta kelgusi eslatma; vaqti hozirgina kelganlari bu songa kirmaydi. */
export function nearest<T extends Planned>(items: T[], now: number, limit: number): T[] {
  const sorted = [...items].sort((a, b) => a.at - b.at);
  return [...sorted.filter((item) => item.at <= now), ...sorted.filter((item) => item.at > now).slice(0, limit)];
}

/**
 * Telefondagi eslatmalarni yangi rejaga keltirish: faqat farqi o'zgaradi. Chaqiruvchi avval yangisini qo'shadi, keyin
 * ortiqchasini o'chiradi, shuning uchun Android ishni yarmida to'xtatsa ham talaba eslatmasiz qolmaydi.
 * planned ichida vaqti hozirgina kelganlar ham bor (planSince): ular qayta qo'shilmaydi, lekin Android hali chiqarmagan
 * bo'lsa, o'chirilmaydi ham. Dars ko'chgan yoki bekor bo'lgan bo'lsa, ro'yxatda yo'q, demak o'chadi.
 * keepTasks: shaxsiy reja o'qilmadi, uning eslatmalariga tegilmaydi.
 */
export function planDiff(existing: string[], planned: Planned[], now: number, keepTasks = false): { add: (Planned & { id: string })[]; cancel: string[] } {
  const wanted = new Map<string, Planned & { id: string }>();

  for (const item of planned) {
    let hash = 5381;
    for (const char of `${item.title}\n${item.body}`) hash = (Math.imul(hash, 33) ^ char.codePointAt(0)!) >>> 0;
    const id = `${item.task ? TASK_PREFIX : LESSON_PREFIX}${item.at}:${hash.toString(36)}`;
    wanted.set(id, { ...item, id });
  }

  return {
    add: [...wanted.values()].filter((item) => item.at > now && !existing.includes(item.id)),
    cancel: existing.filter((id) => id !== TEST_ID && !wanted.has(id) && !(keepTasks && id.startsWith(TASK_PREFIX))),
  };
}

/** Telefonda oldindan rejalashtiriladigan eslatmalar. Internet bo'lmasa ham vaqtida chiqadi. */
export function planReminders(state: State, settings: Settings, now: number, t: Texts, since = now): Planned[] {
  const planned: Planned[] = [];
  const premiumUntil = state.premium && state.until ? Date.parse(state.until) : 0;
  const groups = new Map<string, (Lesson & { start: string })[]>();

  for (const lesson of timed(state.days)) {
    groups.set(lesson.start, [...(groups.get(lesson.start) ?? []), lesson]);
  }

  for (const [start, lessons] of groups) {
    const at = Date.parse(start);
    const body = lessons.map((lesson) => `${lesson.time}, ${lesson.title}${lesson.teacher ? ` (${lesson.teacher})` : ''}`).join('\n');

    if (settings.started) planned.push({ at, title: t.nStarted, body });

    const early = at - settings.minutes * MINUTE;
    if (settings.before && early < premiumUntil) planned.push({ at: early, title: t.nBefore(settings.minutes), body });
  }

  if (settings.morning) {
    for (const day of state.days) {
      const at = Date.parse(`${day.date}T07:00:00+05:00`);
      const lessons = heldLessons(day);
      if (lessons.length && at < premiumUntil) {
        planned.push({
          at,
          title: t.nMorning(lessons.length),
          body: lessons.map((lesson) => `${lesson.time} ${lesson.title}`).join('\n'),
        });
      }
    }
  }

  return nearest(planned.filter((item) => item.at > since), now, MAX_PLANNED);
}

export function subjectOf(lesson: Lesson): string {
  return lesson.course || lesson.title;
}

// Tanlangan darsning eski nusxasini saqlamaymiz.
export function selectedLesson(days: Pick<Day, 'date' | 'lessons'>[], selection: { id: string; date: string } | null) {
  if (!selection) return null;
  const lesson = days.find(day => day.date === selection.date)?.lessons.find(item => item.id === selection.id);
  return lesson ? { lesson, date: selection.date } : null;
}
