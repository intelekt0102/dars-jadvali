import assert from 'node:assert/strict';
import test from 'node:test';
import { demoState } from '../src/demo';
import { nearest, planDiff, planReminders, planSince, TEST_ID } from '../src/logic';
import { TEXTS } from '../src/texts';

const now = Date.parse('2027-01-11T10:00:00+05:00');
const DEFAULTS = { started: true, before: true, changes: true, morning: false, minutes: 10 };
const a = { at: now + 600_000, title: 'Dars', body: 'Tafsir' };
const b = { at: now + 1_200_000, title: 'Dars', body: 'Fiqh' };
const ids = () => planDiff([], [a, b], now).add.map((item) => item.id);

test('Reja o‘zgarmasa, telefondagi eslatmalarga tegilmaydi', () => {
  assert.equal(new Set(ids()).size, 2);
  assert.deepEqual(planDiff(ids(), [a, b], now), { add: [], cancel: [] });
});

test('Dars ko‘chsa, faqat o‘sha eslatma almashadi', () => {
  const next = planDiff(ids(), [a, { ...b, at: b.at + 60_000 }], now);
  assert.deepEqual(next.add.map((item) => item.at), [b.at + 60_000]);
  assert.deepEqual(next.cancel, [ids()[1]]);
});

test('Vaqti kelgan, lekin Android hali chiqarmagan eslatma saqlanadi va qayta qo‘shilmaydi', () => {
  assert.deepEqual(planDiff(ids(), [a, b], a.at + 60_000), { add: [], cancel: [] });
  assert.deepEqual(planDiff([ids()[1]], [a, b], a.at + 60_000), { add: [], cancel: [] });
});

test('Vaqti kelgan dars bekor bo‘lsa yoki ko‘chsa, chiqmagan eslatmasi o‘chadi', () => {
  assert.deepEqual(planDiff(ids(), [b], a.at + 60_000), { add: [], cancel: [ids()[0]] });
  const moved = planDiff(ids(), [{ ...a, at: a.at + 5_400_000 }, b], a.at + 60_000);
  assert.deepEqual([moved.add.length, moved.cancel], [1, [ids()[0]]]);
});

test('Shaxsiy reja o‘qilmasa, uning eslatmalari o‘chmaydi; bajarilgani o‘chadi', () => {
  const [task] = planDiff([], [{ ...a, task: true }], now).add.map((item) => item.id);
  assert.deepEqual(planDiff([task], [], now, true).cancel, []);
  assert.deepEqual(planDiff([task], [], now).cancel, [task]);
  assert.notEqual(task, ids()[0]);
});

test('planReminders: since berilsa, hozirgina kelgan dars ham ro‘yxatda', () => {
  const state = demoState(now, 'uz');
  const all = planReminders(state, DEFAULTS, now, TEXTS.uz);
  const start = all[0].at;
  assert.ok(!planReminders(state, DEFAULTS, start + 60_000, TEXTS.uz).some((item) => item.at === start));
  assert.ok(planReminders(state, DEFAULTS, start + 60_000, TEXTS.uz, planSince(start + 60_000)).some((item) => item.at === start));
});

test('Bekor qilingan kelgusi dars o‘chadi', () => {
  assert.deepEqual(planDiff(ids(), [b], now).cancel, [ids()[0]]);
});

test('Eski versiyadan qolganlari o‘chadi, sinov eslatmasi qoladi, takror qo‘shilmaydi', () => {
  const next = planDiff(['0b7c-uuid', TEST_ID], [a, { ...a }], now);
  assert.equal(next.add.length, 1);
  assert.deepEqual(next.cancel, ['0b7c-uuid']);
});

test('Hozirgina o‘tgan eslatmalar kelgusilarning o‘rnini olmaydi', () => {
  const list = [-3, -2, -1, 1, 2, 3].map((minute) => ({ ...a, at: now + minute * 60_000 }));
  assert.deepEqual(nearest(list, now, 2).map((item) => (item.at - now) / 60_000), [-3, -2, -1, 1, 2]);
});
