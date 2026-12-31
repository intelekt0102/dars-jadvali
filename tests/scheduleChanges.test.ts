import assert from 'node:assert/strict';
import test from 'node:test';
import { platformNotes } from '../src/platformNotes';
import { demoState } from '../src/demo';
import { focusLesson, planReminders, selectedLesson } from '../src/logic';
import { normalizeSchedule, usableState } from '../src/snapshot';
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


test('UZ ta’tili va RU bo‘sh kuni alohida, filtrda faqat tegishli sayt', () => {
  const s = demoState(now, 'uz'), d = s.days[6];
  d.holiday = '';
  assert.deepEqual(platformNotes(s, d, TEXTS.uz), ['O‘zbek platformasi · Dam olish kuni', 'Rus platformasi · Bu kuni dars yo‘q']);
  assert.deepEqual(platformNotes(s, d, TEXTS.ru, 'ru'), ['Русская платформа · В этот день занятий нет']);
  assert.deepEqual(platformNotes(s, d, TEXTS.ru, 'uz'), ['Узбекская платформа · Выходной']);
  d.holiday = 'Dam olish kuni';
  assert.deepEqual(platformNotes(s, d, TEXTS.ru, 'uz'), ['Узбекская платформа · Выходной']);
});

test('Har bir bo‘sh sayt nomi, yakka hisob va RU taqvim izohi', () => {
  const s = demoState(now, 'uz');
  assert.deepEqual(platformNotes(s, s.days[1], TEXTS.uz), ['Rus platformasi · Bu kuni dars yo‘q']);
  assert.deepEqual(platformNotes(s, s.days[5], TEXTS.uz), ['O‘zbek platformasi · Bu kuni dars yo‘q']);
  assert.equal(platformNotes(s, s.days[6], TEXTS.uz).length, 2);
  s.sites.shift();
  s.days[6].perSite!.ru!.marks.push('Bayram');
  assert.deepEqual(platformNotes(s, s.days[6], TEXTS.uz), ['Rus platformasi · Bayram']);
});

test('Yetishmagan, eskirgan, xatoli va kutilayotgan jadval bo‘sh kun emas', () => {
  const s = demoState(now, 'uz'), d = s.days[6];
  const check = () => assert.deepEqual(platformNotes(s, d, TEXTS.uz, 'ru'), [TEXTS.uz.siteRu + ' · ' + TEXTS.uz.noData]);
  delete d.perSite!.ru;
  check();
  d.perSite!.ru = { marks: [], stale: true };
  check();
  d.perSite!.ru.stale = false;
  s.sites[1].problem = 'site_down';
  check();
  s.sites[1].problem = null;
  s.pending = true;
  check();
  assert.equal(usableState({...s, days:[{...d, perSite: {ru: {marks: 3}}}]}), false);
});

test('Eski serverdagi UZ izohi RU filtriga o‘tmaydi', () => {
  const s = demoState(now, 'uz'), d = s.days[5];
  delete d.perSite;
  d.marks = ['UZ · Ta’til'];
  assert.deepEqual(platformNotes(s, d, TEXTS.uz), ['O‘zbek platformasi · Ta’til']);
  assert.deepEqual(platformNotes(s, d, TEXTS.uz, 'ru'), []);
});

test('Kun izohi saqlanadi, bo‘sh RU katagida dars yo‘q, vaqtli dars yashirilmaydi', () => {
  const s = demoState(now, 'uz'), d = s.days[6];
  d.holiday = 'Qishki ta’til';
  d.perSite!.uz!.marks = ['Onlayn darslar bo‘lmaydi'];
  d.perSite!.ru!.marks = ['  '];
  assert.deepEqual(platformNotes(s, d, TEXTS.uz), [
    'O‘zbek platformasi · Qishki ta’til · Onlayn darslar bo‘lmaydi',
    'Rus platformasi · Bu kuni dars yo‘q',
  ]);
  d.perSite!.ru!.marks = ['Новый Год'];
  assert.deepEqual(platformNotes(s, d, TEXTS.uz, 'ru'), ['Rus platformasi · Новый Год']);
  d.lessons = s.days[5].lessons;
  d.perSite!.ru!.marks = [];
  assert.deepEqual(platformNotes(s, d, TEXTS.uz, 'ru'), []);
});
