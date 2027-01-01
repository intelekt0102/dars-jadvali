import assert from 'node:assert/strict';
import test from 'node:test';

import { demoResults, demoState } from '../src/demo';
import { changeText, dayKey, daysBetween, focusLesson, mondayOf, planReminders, rangeText, weekday } from '../src/logic';
import { TEXTS } from '../src/texts';
import type { State } from '../src/types';

const at = (text: string) => Date.parse(text + ':00+05:00');
const settings = { started: true, before: true, changes: true, morning: true, minutes: 10 };
const now = at('2027-01-11T16:00');
const base = demoState(now, 'uz');
const t = TEXTS.uz;

test('kun Toshkent vaqti bilan', () => {
  assert.equal(dayKey(at('2027-01-11T00:01')), '2027-01-11');
  assert.equal(dayKey(at('2027-01-10T23:59')), '2027-01-10');
  assert.equal(weekday('2027-01-11'), 0);
  assert.equal(mondayOf('2027-01-17'), '2027-01-11');
  assert.equal(daysBetween('2027-01-11', '2027-02-14'), 34);
  assert.equal(rangeText('2027-02-14', '2027-02-15', t), '14–15-fevral');
  assert.equal(rangeText('2026-11-30', '2026-12-01', t), '30-noyabr – 1-dekabr');
});

test('keyingi va boshlangan dars', () => {
  assert.equal(focusLesson(base.days, now)?.lesson.time, '17:30');
  assert.equal(focusLesson(base.days, at('2027-01-11T17:30'))?.started, true);
  assert.equal(focusLesson(base.days, at('2027-01-11T18:44'))?.lesson.time, '17:30');
  assert.equal(focusLesson(base.days, at('2027-01-11T18:45'))?.lesson.time, '18:45');
  assert.equal(focusLesson(base.days, at('2027-01-11T23:00'))?.lesson.start, '2027-01-12T17:30:00+05:00');
  assert.equal(focusLesson([], now), null);
});

test('eslatmalar rejasi', () => {
  const plan = planReminders(base, settings, now, t);
  assert.deepEqual(plan.slice(0, 2).map((item) => [item.at, item.title]), [
    [at('2027-01-11T17:20'), 'Darsga 10 daqiqa qoldi'], [at('2027-01-11T17:30'), 'Dars boshlandi'],
  ]);
  assert.ok(plan.length <= 50 && plan.every((item) => item.at > now));
  assert.equal(plan.find((item) => item.title === 'Bugun 2 ta dars')?.at, at('2027-01-12T07:00'));
});

test('bepul: faqat «Dars boshlandi»; Premium tugagandan keyingi eslatma rejalashtirilmaydi', () => {
  const free: State = { ...base, premium: false, until: null };
  assert.deepEqual([...new Set(planReminders(free, settings, now, t).map((item) => item.title))], ['Dars boshlandi']);
  const ending: State = { ...base, until: new Date(at('2027-01-11T18:00')).toISOString() };
  assert.equal(planReminders(ending, settings, now, t).filter((item) => item.title !== 'Dars boshlandi').length, 1);
});

test('ta’til kuni eslatma yo‘q, bir vaqtdagi darslar bitta xabarda', () => {
  const holiday: State = { ...base, days: base.days.map((day) => ({ ...day, holiday: '', lessons: day.lessons.filter((item) => item.site === 'uz') })) };
  assert.equal(planReminders(holiday, settings, now, t).length, 0);
  const lesson = base.days[0].lessons[0];
  const twice: State = { ...base, days: [{ ...base.days[0], lessons: [lesson, { ...lesson, id: 'x', title: 'Hadis' }] }] };
  const started = planReminders(twice, settings, now, t).filter((item) => item.title === 'Dars boshlandi');
  assert.equal(started.length, 1);
  assert.equal(started[0].body.split('\n').length, 2);
});

test('o‘zgarish matni: o‘tgan kun kirmaydi', () => {
  const change = { id: 1, day: '2027-01-11', at: '', removed: [], added: [{ time: '20:00', title: 'Hadis' }], moved: [{ time: '20:30', title: 'Tafsir', from: '20:00' }], holiday: null };
  assert.equal(changeText([change, { ...change, day: '2027-01-10' }], now, t), 'Bugun: Tafsir 20:00 dan 20:30 ga ko‘chdi; Hadis qo‘shildi, 20:00');
});

test('ikki tilda bir xil tuzilma', () => {
  assert.equal(TEXTS.ru.features.length, t.features.length);
  assert.deepEqual(TEXTS.ru.features.map((row) => row[1]), t.features.map((row) => row[1]));
  assert.deepEqual(Object.keys(TEXTS.ru.errors), Object.keys(t.errors));
});

test('Dars boshlanishi bilan holat almashadi va birinchi daqiqada nol yozilmaydi', () => {
  const start = at('2027-01-11T17:30');
  assert.equal(focusLesson(base.days, start - 1)?.started, false);
  assert.equal(focusLesson(base.days, start)?.started, true);
  assert.deepEqual(TEXTS.uz.ago(0), { big: 'Hozirgina', small: 'boshlandi' });
  assert.deepEqual(TEXTS.ru.ago(0), { big: 'Только что', small: 'началось' });
  assert.equal(TEXTS.uz.ago(1).big, '1');
});

test('sample exam headings and statuses use the selected language', () => {
  for (const [lang, name, state] of [['uz', 'Oraliq nazorat', 'O‘tdi'], ['ru', 'Промежуточный контроль', 'Сдано']] as const) {
    const exam = demoResults(now, lang).exams?.[0];
    assert.equal(exam?.name, name);
    assert.equal(exam?.items[0].state, state);
  }
});
