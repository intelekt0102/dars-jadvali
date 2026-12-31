import assert from 'node:assert/strict';
import test from 'node:test';
import { demoState } from '../src/demo';
import { focusLesson, planReminders, selectedLesson } from '../src/logic';
import { normalizeSchedule } from '../src/snapshot';
import { TEXTS } from '../src/texts';
import { widgetFrames } from '../src/widgetData';

const now = Date.parse('2027-01-11T06:00:00+05:00');
const settings = { morning: true, before: true, started: true, changes: true, minutes: 10 };

test('Eski serverdagi UZ ta’tili RU darsiga, vidjetga va eslatmaga ta’sir qilmaydi', () => {
  const raw = demoState(now, 'uz');
  raw.days[0].holiday = 'Ta’til';
  const state = normalizeSchedule(raw);
  assert.equal(focusLesson(state.days, now)?.lesson.site, 'ru');
  assert.deepEqual(state.days[0].marks, ['UZ · Ta’til']);
  assert.deepEqual(widgetFrames(state, now, TEXTS.uz)[0].rows.map(r => r.text), ['Tafsir']);
  const plan = planReminders(state, settings, now, TEXTS.uz).filter(p => p.at < now + 18 * 3600000);
  assert.equal(plan.length, 3);
  assert.ok(plan.every(p => p.body.includes('Tafsir') && !p.body.includes('Fiqh')));
  assert.deepEqual(normalizeSchedule(state), state);
});

test('Fan yoki ustoz o‘zgarsa tanlangan katak, eslatma va vidjet yangilanadi', () => {
  const raw = demoState(now, 'uz');
  const day = raw.days[0], lesson = day.lessons[0];
  const selection = { id: lesson.id, date: day.date };
  lesson.title = 'Seminar';
  for (const course of ['Yangi fan', 'Mantiq']) {
    Object.assign(lesson, { course, teacher: course + ' ustozi' });
    const state = normalizeSchedule(raw);
    const current = selectedLesson(state.days, selection)!.lesson;
    assert.equal(current.title, course + ' — Seminar');
    assert.equal(current.teacher, lesson.teacher);
    assert.equal(widgetFrames(state, now, TEXTS.uz)[0].rows[0].text, current.title);
    assert.ok(planReminders(state, settings, now, TEXTS.uz).some(p => p.body.includes(current.title) && p.body.includes(current.teacher)));
    assert.deepEqual(normalizeSchedule(state), state);
  }
  day.lessons.shift();
  assert.equal(selectedLesson(raw.days, selection), null);
});
