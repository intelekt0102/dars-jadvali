import assert from 'node:assert/strict';
import test from 'node:test';
import { planDiff, TEST_ID } from '../src/logic';

const now = 1_800_000_000_000;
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

test('Vaqti kelgan, lekin Android hali chiqarmagan eslatma saqlanadi', () => {
  assert.deepEqual(planDiff(ids(), [b], a.at + 60_000).cancel, []);
  assert.deepEqual(planDiff(ids(), [b], a.at + 31 * 60_000).cancel, [ids()[0]]);
});

test('Bekor qilingan kelgusi dars o‘chadi', () => {
  assert.deepEqual(planDiff(ids(), [b], now).cancel, [ids()[0]]);
});

test('Eski versiyadan qolganlari o‘chadi, sinov eslatmasi qoladi, takror qo‘shilmaydi', () => {
  const next = planDiff(['0b7c-uuid', TEST_ID], [a, { ...a }], now);
  assert.equal(next.add.length, 1);
  assert.deepEqual(next.cancel, ['0b7c-uuid']);
});
