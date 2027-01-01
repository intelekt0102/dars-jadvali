// Vidjet nimani ko'rsatadi. Bu yerda oldindan «kadrlar» tuziladi: har biri qaysi daqiqadan boshlab ko'rinishi bilan.
// Android qismi (modules/kazan-widget) faqat vaqtiga mos kadrni chizadi, shuning uchun vidjet internetsiz ham,
// dastur yopiq bo'lsa ham o'z vaqtida almashadi.
import { dateText, dayKey, dayTitle, heldLessons, shiftDay, STARTED_MINUTES } from './logic';
import type { Texts } from './texts';
import type { Day, State } from './types';

export type Row = { time: string; text: string; kind: 'next' | 'now' | 'past' };
export type Frame = { at: number; title: string; side: string; partial?: boolean; rows: Row[]; note: string };

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const midnight = (key: string) => Date.parse(`${key}T00:00:00+05:00`);
const note = (at: number, text: string): Frame => ({ at, title: 'Kazan Schedule', side: '', rows: [], note: text });

function span(lesson: Day['lessons'][number]): [number, number] | null {
  if (!lesson.start) return null;
  const start = Date.parse(lesson.start);
  return [start, lesson.end ? Date.parse(lesson.end) : start + STARTED_MINUTES * MINUTE];
}

function rowsAt(day: Day, at: number): Row[] {
  return heldLessons(day).map((lesson) => {
    const time = span(lesson);
    return { time: lesson.time, text: lesson.title, kind: !time || at < time[0] ? 'next' : at < time[1] ? 'now' : 'past' };
  });
}

function frameAt(state: State, at: number, t: Texts): Frame {
  const today = dayKey(at);
  const free = (day: Day) => !heldLessons(day).length;
  const day = state.days.find((item) => item.date === today);
  const rows = day && !free(day) ? rowsAt(day, at) : [];

  if (rows.some((row) => row.kind !== 'past')) {
    return { at, title: `${t.today}, ${dateText(today, t)}`, side: t.lessonCount(rows.length), rows, note: '' };
  }

  // Bugun dars yo'q yoki tugadi: keyingi darsli kun
  const side = rows.length ? t.widgetDone : day?.holiday != null ? 'UZ · ' + t.changeHoliday(day.holiday) : t.widgetFree;
  const next = state.days.filter((item) => item.date > today && !free(item)).sort((a, b) => a.date.localeCompare(b.date))[0];
  if (!next) return { at, title: `${t.today}, ${dateText(today, t)}`, side: '', rows: [], note: side };

  const tomorrow = next.date === shiftDay(today, 1);
  return { at, title: tomorrow ? `${t.tomorrow}, ${dateText(next.date, t)}` : dayTitle(next.date, today, t), side, rows: rowsAt(next, at), note: '' };
}

/** null — hisobga kirilmagan. Birinchi kadr hozirgi, qolganlari o'z vaqtida almashadi. */
export function widgetFrames(state: State | null, now: number, t: Texts): Frame[] {
  if (!state) return [note(0, t.widgetSignIn)];

  const paidUntil = !state.premium ? 0 : state.until ? Date.parse(state.until) : Infinity;
  if (!(paidUntil > now)) return [note(0, t.widgetLocked)];

  const last = state.days.reduce((key, day) => (day.date > key ? day.date : key), '');
  // Saytlar turli vaqtda yangilanadi. Biri eskirsa, ikkinchisining darslari qoladi.
  const snapshot = Math.min(now, Date.parse(state.now));
  const expiry = new Map(state.sites.map(({ site, updated }) => {
    const fetched = updated ? Math.min(snapshot, Date.parse(updated)) : NaN;
    return [site, Number.isFinite(fetched) ? fetched + 7 * DAY : 0] as const;
  }));
  const stale = last ? Math.min(midnight(last) + DAY, Math.max(0, ...expiry.values())) : 0;
  if (!(stale > now)) return [note(0, t.widgetStale)];

  const end = Math.min(stale, paidUntil);
  const moments = new Set<number>([now, ...expiry.values()]);
  for (const day of state.days) {
    moments.add(midnight(day.date));
    for (const lesson of day.lessons) span(lesson)?.forEach((moment) => moments.add(moment));
  }

  const frames: Frame[] = [];
  for (const at of [...moments].filter((moment) => moment >= now && moment < end).sort((a, b) => a - b)) {
    const days = state.days.map((day) => ({
      ...day, lessons: day.lessons.filter(({ site }) => (expiry.get(site) ?? 0) > at),
    }));
    const frame = frameAt({ ...state, days }, at, t);
    const today = days.find(day => day.date === dayKey(at));
    const missing = state.sites.find(({ site }) => (expiry.get(site) ?? 0) <= at
      || !today || (today.perSite && (!today.perSite[site] || today.perSite[site]?.stale)));
    if (missing) {
      const warning = t.widgetPartial(missing.site);
      if (frame.rows.length) { frame.side = warning; frame.partial = true; }
      else frame.note = warning;
    }
    const previous = frames[frames.length - 1];
    if (!previous || JSON.stringify({ ...previous, at }) !== JSON.stringify(frame)) frames.push(frame);
  }

  frames[0].at = 0; // telefon soati biroz orqaga surilsa ham birinchi kadr ko'rinadi
  return [...frames, note(end, end === paidUntil ? t.widgetLocked : t.widgetStale)];
}

const MAX_IPHONE = 60;

/** iPhone vidjeti ko'p kadrni ko'tarmaydi: ortig'i qirqiladi, lekin oxirida eski darslar emas, «eskirgan» yozuvi turadi. */
export function trimFrames(frames: Frame[], t: Texts): Frame[] {
  return frames.length <= MAX_IPHONE ? frames : [...frames.slice(0, MAX_IPHONE - 1), note(frames[MAX_IPHONE - 1].at, t.widgetStale)];
}
