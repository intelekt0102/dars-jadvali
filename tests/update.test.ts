import assert from 'node:assert/strict';
import test from 'node:test';

import { isNewer, mayOffer } from '../src/updateRule';

test('Yangilanish kuniga bir marta taklif qilinadi', () => {
  const now = Date.parse('2027-02-01T10:00:00+05:00');
  assert.equal(mayOffer(0, now), true);
  assert.equal(mayOffer(now - 60_000, now), false);
  assert.equal(mayOffer(now - 86_400_000, now), true);
  assert.equal(mayOffer(now + 3_600_000, now), true);
});

test('Versiyalar son sifatida solishtiriladi', () => {
  for (const [a, b] of [['0.10.0', '0.9.2'], ['1.0', '0.9.9'], ['1.0.1', '1.0']]) {
    assert.equal(isNewer(a, b), true);
    assert.equal(isNewer(b, a), false);
  }
  for (const same of [['1.0', '1.0.0'], ['', '1.0'], [undefined, '1.0'], ['1.0-beta', '0.9'], ['2', null]]) assert.equal(isNewer(same[0], same[1]), false);
});
