import assert from 'node:assert/strict';
import test from 'node:test';
import { demoState } from '../src/demo';
import { TEXTS } from '../src/texts';
import type { State } from '../src/types';
import { trimFrames, widgetFrames, type Frame } from '../src/widgetData';

// Dushanba: 17:30, 18:45, 20:30
const at = (text: string) => Date.parse(`${text}:00+05:00`);
const now = at('2027-01-11T10:00');
const state = (extra: Partial<State> = {}): State => ({ ...demoState(now, 'uz'), premium: true, until: '2027-06-01T00:00:00+05:00', ...extra });
const frames = widgetFrames(state(), now, TEXTS.uz);
const shown = (moment: string, list: Frame[] = frames) => [...list].reverse().find((frame) => frame.at <= at(moment))!;
const kinds = (frame: Frame) => frame.rows.map((row) => row.kind).join();

test('Bugungi darslar, boshlanganda va tugaganda o‘zi almashadi', () => {
  assert.equal(shown('2027-01-11T10:00').title, 'Bugun, 11-yanvar');
  assert.equal(kinds(shown('2027-01-11T17:29')), 'next,next,next');
  assert.equal(kinds(shown('2027-01-11T17:30')), 'now,next,next');
  assert.equal(kinds(shown('2027-01-11T18:46')), 'past,now,next');
  assert.equal(kinds(shown('2027-01-11T20:10')), 'past,past,next');
});

test('Darslar tugagach ertangisi, yarim tundan keyin «Bugun»', () => {
  const evening = shown('2027-01-11T22:00');
  assert.deepEqual([evening.title, evening.side, evening.rows[0].text], ['Ertaga, 12-yanvar', TEXTS.uz.widgetDone, 'Tajvid amaliy']);
  assert.equal(shown('2027-01-12T00:01').title, 'Bugun, 12-yanvar');
  // Yakshanba dars yo'q: dushanbaniki
  assert.deepEqual([shown('2027-01-17T12:00').side, shown('2027-01-17T12:00').title], [TEXTS.uz.widgetFree, 'Ertaga, 18-yanvar']);
});

test('Dam olish kuni', () => {
  const free = state();
  free.days[0].holiday = 'Bayram';
  free.days[0].lessons = free.days[0].lessons.filter((item) => item.site === 'uz');
  const frame = widgetFrames(free, now, TEXTS.uz)[0];
  assert.deepEqual([frame.side, frame.title], ['UZ · Bayram', 'Ertaga, 12-yanvar']);
});

test('Premium tugagan daqiqada yopiladi, bir hafta yangilanmasa eskirgan deyiladi', () => {
  const short = widgetFrames(state({ until: '2027-01-12T12:00:00+05:00' }), now, TEXTS.uz);
  assert.equal(shown('2027-01-12T11:59', short).note, '');
  assert.equal(shown('2027-01-12T12:00', short).note, TEXTS.uz.widgetLocked);
  assert.equal(shown('2027-01-18T10:01').note, TEXTS.uz.widgetStale);
  for (const locked of [state({ premium: false }), state({ until: '2027-01-11T09:00:00+05:00' })]) {
    assert.deepEqual(widgetFrames(locked, now, TEXTS.uz).map((frame) => frame.note), [TEXTS.uz.widgetLocked]);
  }
  assert.equal(widgetFrames(state({ until: null }), now, TEXTS.uz).at(-1)!.note, TEXTS.uz.widgetStale);
});

test('Hisobdan chiqilsa darslar ko‘rinmaydi; bo‘sh jadval yiqitmaydi; kadrlar tartibli', () => {
  assert.deepEqual(widgetFrames(null, now, TEXTS.ru).map((frame) => [frame.note, frame.rows.length]), [[TEXTS.ru.widgetSignIn, 0]]);
  assert.equal(widgetFrames(state({ days: [] }), now, TEXTS.uz)[0].note, TEXTS.uz.widgetStale);
  const empty = state(); empty.days.forEach((day) => { day.lessons = []; });
  assert.equal(widgetFrames(empty, now, TEXTS.uz)[0].note, TEXTS.uz.widgetFree);
  assert.ok(frames.every((frame, index) => !index || frame.at > frames[index - 1].at));
  assert.ok(frames.length < 100);
});

test('Qayta rejalash va serverdan eski jadval kelishi vidjet muddatini uzaytirmaydi', () => {
  const cached = state();
  const later = at('2027-01-15T10:00');
  assert.equal(widgetFrames(cached, later, TEXTS.ru).at(-1)!.at, at('2027-01-18T10:00'));
  cached.now = new Date(later).toISOString();
  cached.sites.forEach(site => { site.updated = '2027-01-08T10:00:00+05:00'; });
  assert.equal(widgetFrames(cached, later, TEXTS.ru)[0].note, TEXTS.ru.widgetStale);
  assert.equal(widgetFrames(state({ until: 'invalid' }), now, TEXTS.uz)[0].note, TEXTS.uz.widgetLocked);
});

test('Bitta sayt eskirgan daqiqada faqat uning darslari yashiriladi', () => {
  const mixed = state();
  mixed.sites[0].updated = '2027-01-04T12:00:00+05:00';
  const list = widgetFrames(mixed, now, TEXTS.uz);
  assert.equal(shown('2027-01-11T11:59', list).rows.length, 3);
  assert.deepEqual(shown('2027-01-11T12:00', list).rows.map(r => r.text), ['Tafsir']);
  assert.equal(shown('2027-01-18T10:00', list).note, TEXTS.uz.widgetStale);
  mixed.sites[0].updated = null;
  assert.deepEqual(widgetFrames(mixed, now, TEXTS.ru)[0].rows.map(r => r.text), ['Tafsir']);
  mixed.sites.pop();
  assert.equal(widgetFrames(mixed, now, TEXTS.ru)[0].note, TEXTS.ru.widgetStale);
});

test('Qisman eskirgan jadval dars yo‘q deb ko‘rsatilmaydi', () => {
  const mixed = state();
  mixed.sites[0].updated = null;
  const tomorrow = at('2027-01-12T10:00');
  const frame = widgetFrames(mixed, tomorrow, TEXTS.uz)[0];
  assert.ok(frame.rows.length);
  assert.equal(frame.side, 'UZ yangilanmagan');
  mixed.days = mixed.days.slice(0, 2);
  assert.equal(widgetFrames(mixed, tomorrow, TEXTS.ru)[0].note, 'UZ не обновлён');
});

test('iPhone uchun qirqilganda oxirida eski dars qolmaydi', () => {
  assert.equal(trimFrames(frames, TEXTS.uz).length, Math.min(frames.length, 60));
  const many = Array.from({ length: 80 }, (_, at): Frame => ({ at, title: '', side: '', rows: [], note: '' }));
  const cut = trimFrames(many, TEXTS.uz);
  assert.deepEqual([cut.length, cut[59].at, cut[59].note], [60, 59, TEXTS.uz.widgetStale]);
});
