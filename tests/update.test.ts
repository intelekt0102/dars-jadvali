import assert from 'node:assert/strict';
import test from 'node:test';

import { mayOffer } from '../src/updateRule';

test('Yangilanish kuniga bir marta taklif qilinadi', () => {
  const now = Date.parse('2027-02-01T10:00:00+05:00');
  assert.equal(mayOffer(0, now), true);
  assert.equal(mayOffer(now - 60_000, now), false);
  assert.equal(mayOffer(now - 86_400_000, now), true);
  assert.equal(mayOffer(now + 3_600_000, now), true);
});
