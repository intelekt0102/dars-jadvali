// Ikki platforma bir-biriga bog'liq emas; saytdagi o'zgarishlar to'g'ri ko'rsatiladi.
import assert from 'node:assert/strict';
import test from 'node:test';

import { demoState } from '../src/demo';
import { changeLines, focusLesson, planReminders, siteLink } from '../src/logic';
import { usableState } from '../src/snapshot';
import { TEXTS } from '../src/texts';
import type { Change, Lesson, State } from '../src/types';
import { widgetFrames } from '../src/widgetData';

const at = (text: string) => Date.parse(`${text}:00+05:00`);
const now = at('2027-01-11T10:00');
const settings = { started: true, before: true, changes: true, morning: true, minutes: 10 };
const t = TEXTS.uz;
const lesson = (site: 'uz' | 'ru', time: string, title: string): Lesson => ({
  id: site + time, site, time, title, course: '', teacher: '', status: 'upcoming', end: null, start: `2027-01-11T${time}:00+05:00`,
});

/** 11-yanvar: o'zbek platformasida ta'til, rus platformasida dars bor. */
function holiday(): State {
  const state = demoState(now, 'uz');
  return { ...state, until: '2027-06-01T00:00:00+05:00', days: state.days.map((day) => (day.date === '2027-01-11'
    ? { ...day, holiday: 'Qishki ta’til', lessons: [lesson('uz', '17:30', 'Aqiyda'), lesson('ru', '18:00', 'Tafsir')] }
    : { ...day, lessons: [] })) };
}

test('O‘zbek platformasidagi ta’til rus platformasi darslarini o‘chirmaydi', () => {
  const state = holiday();
  assert.equal(focusLesson(state.days, now)?.lesson.title, 'Tafsir');
  assert.deepEqual(planReminders(state, settings, now, t).map((item) => new Date(item.at).toISOString().slice(11, 16)), ['12:50', '13:00']);
  const morning = planReminders(state, settings, at('2027-01-11T06:00'), t)[0];
  assert.deepEqual([morning.title, morning.body], [t.nMorning(1), '18:00 Tafsir']);
  assert.deepEqual(widgetFrames(state, now, t)[0].rows.map((row) => row.text), ['Tafsir']);
  state.days.forEach((day) => { day.lessons = day.lessons.filter((item) => item.site === 'uz'); });
  assert.equal(focusLesson(state.days, now), null);
  assert.deepEqual(planReminders(state, settings, now, t), []);
});

test('Eskirgan sayt vidjetda «dars yo‘q» bo‘lib ko‘rinmaydi', () => {
  const state = holiday();
  state.sites[1].updated = '2027-01-01T10:00:00+05:00';
  const frame = widgetFrames(state, now, t)[0];
  assert.deepEqual(frame.rows, []);
  assert.match(frame.note, /RU jadvali yangilanmagan/);
  state.days[0].holiday = null;
  assert.equal(widgetFrames(state, now, t)[0].side, t.widgetSiteStale('RU'));
});

test('Sayt havolasi serverdan olinadi, faqat https', () => {
  const state = holiday();
  assert.equal(siteLink(state, 'uz', 'ru'), 'https://uz.do-kazankiu.ru/ru/profile/my-online-lessons');
  state.sites[1].link = 'https://yangi.example/course/2';
  assert.equal(siteLink(state, 'ru', 'uz'), 'https://yangi.example/course/2');
  for (const bad of ['javascript:alert(1)', 'http://x.uz', 'https:///x']) {
    state.sites[1].link = bad;
    assert.equal(siteLink(state, 'ru', 'uz'), 'https://do-kazankiu.ru/my/');
  }
});

test('Dars yoki ustoz almashgani bitta qatorda; eski saqlangan holat ham o‘qiladi', () => {
  const change: Change = { id: 1, day: '2027-01-11', at: '2027-01-11T09:00:00+05:00', removed: [], added: [], moved: [], holiday: null, changed: [
    { title: 'Hadis', time: '17:30', from: 'Fiqh' }, { title: 'Tafsir', time: '18:45', from: 'Karimov', teacher: 'Salimov' }] };
  assert.deepEqual(changeLines(change, t), ['17:30: Fiqh o‘rniga Hadis', 'Tafsir, 18:45: ustoz Karimov o‘rniga Salimov']);
  assert.deepEqual(changeLines(change, TEXTS.ru), ['17:30: Hadis вместо Fiqh', 'Tafsir, 18:45: преподаватель Salimov вместо Karimov']);
  const state = { ...holiday(), changes: [change] };
  assert.equal(usableState(state), true);
  assert.equal(usableState({ ...state, changes: [{ ...change, changed: undefined }] }), true);
  assert.equal(usableState({ ...state, changes: [{ ...change, changed: [{ title: 'x' }] }] }), false);
});
