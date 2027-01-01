// Namuna rejimi: hisobsiz ko'rish uchun o'ylab topilgan darslar (do'kon tekshiruvchilari uchun ham kerak bo'ladi).
import { dayKey, mondayOf, shiftDay } from './logic';
import type { Day, Lang, Results, Site, State } from './types';

type Row = [time: string, title: string, course: string, teacher: string, site: Site];

const WEEK: Row[][] = [
  [['17:30', 'Aqiyda amaliy', 'Aqiyda', 'Karimov A.', 'uz'], ['18:45', 'Fiqh savol-javob', 'Fiqh', 'Rahimov S.', 'uz'], ['20:30', 'Tafsir', 'Tafsir', 'Yusupov M.', 'ru']],
  [['17:30', 'Tajvid amaliy', 'Tajvid', 'Aliyev B.', 'uz'], ['20:00', 'Aqiyda savol-javob', 'Aqiyda', 'Karimov A.', 'uz']],
  [['18:45', 'Arab tili', 'Arab tili', 'Sodiqov N.', 'uz'], ['20:00', 'Hadis', 'Hadis', 'Umarov I.', 'ru']],
  [['17:30', 'Fiqh amaliy', 'Fiqh', 'Rahimov S.', 'uz'], ['18:45', 'Tajvid', 'Tajvid', 'Aliyev B.', 'uz'], ['21:00', 'Tafsir savol-javob', 'Tafsir', 'Yusupov M.', 'uz']],
  [['17:30', 'Arab tili amaliy', 'Arab tili', 'Sodiqov N.', 'uz']],
  [['10:00', 'Hadis', 'Hadis', 'Umarov I.', 'ru']],
  [],
];

export function demoState(now: number, lang: Lang): State {
  const today = dayKey(now);
  const monday = mondayOf(today);
  const days: Day[] = Array.from({ length: 14 }, (_, index) => {
    const date = shiftDay(monday, index);
    return {
      date,
      holiday: null,
      marks: [],
      perSite: { uz: { marks: [], stale: false }, ru: { marks: [], stale: false } },
      lessons: WEEK[index % 7].map(([time, title, course, teacher, site]) => ({
        id: `${date}-${time}`, site, time, title, course, teacher, status: 'upcoming', end: null, start: `${date}T${time}:00+05:00`,
      })),
    };
  });
  const moved = days.find((day) => day.date > today && day.lessons.some((lesson) => lesson.course === 'Tafsir'));
  const tafsir = moved?.lessons.find((lesson) => lesson.course === 'Tafsir');

  return {
    now: new Date(now).toISOString(),
    lang,
    premium: true,
    trial: true,
    until: new Date(now + 7 * 86_400_000).toISOString(),
    sites: [
      { site: 'uz', updated: new Date(now).toISOString(), problem: null, group: '' },
      { site: 'ru', updated: new Date(now).toISOString(), problem: null, group: '' },
    ],
    days,
    changes: moved && tafsir
      ? [{ id: 1, day: moved.date, at: new Date(now).toISOString(), removed: [], added: [], holiday: null, moved: [{ time: tafsir.time, title: tafsir.title, from: '20:00' }] }]
      : [],
  };
}

export function demoResults(now: number, lang: Lang = 'uz'): Results {
  const today = dayKey(now);
  const subject = (name: string, target: number, done: number) => ({ name, target, done, need: Math.max(0, target - done), left: 4, next: '' });
  const dotted = (key: string) => key.split('-').reverse().join('.');

  return {
    practical: {
      period: `${dotted(shiftDay(today, -14))} – ${dotted(shiftDay(today, 30))}`,
      attendance: '89%',
      subjects: [subject('Aqiyda', 4, 3), subject('Fiqh', 2, 2), subject('Arab tili', 6, 4), subject('Tajvid', 4, 2), subject('Hadis', 3, 3)],
    },
    exams: [{
      name: lang === 'ru' ? 'Промежуточный контроль' : 'Oraliq nazorat',
      items: [['Aqiyda', '88 / 100', '80'], ['Rus tili', '91 / 100', '80'], ['Hadis', '71 / 100', '70'], ['Fiqh', '43 / 50', '40']]
        .map(([name, score, need]) => ({ name, score, need, date: '', state: lang === 'ru' ? 'Сдано' : 'O‘tdi' })),
    }],
    deadlines: [{ control: '2', kind: 'test', from: shiftDay(today, 34), to: shiftDay(today, 35) }],
    updated: new Date(now).toISOString(),
    problem: null,
  };
}
