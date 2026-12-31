import assert from 'node:assert/strict';
import test from 'node:test';
import { SessionWrites } from '../src/session';

test('Sign out drains current writes and ignores late results from the old session', async () => {
  const w = new SessionWrites();
  const old = w.current;
  const seen: string[] = [];
  const first = w.run(async () => { await Promise.resolve(); seen.push('old'); });
  await Promise.resolve();
  const queued = w.run(async () => { seen.push('queued'); });
  const reset = w.reset(async () => { seen.push('clear'); });
  const late = w.run(async () => { seen.push('late'); }, old);
  const fresh = w.run(async () => { seen.push('new'); });
  await Promise.all([first, queued, reset, late, fresh]);
  assert.deepEqual(seen, ['old', 'clear', 'new']);
});

test('Storage error propagates but does not block later cleanup', async () => {
  const w = new SessionWrites();
  await assert.rejects(w.run(async () => { throw Error('write'); }), /write/);
  let cleared = false;
  await w.reset(async () => { cleared = true; });
  assert.equal(cleared, true);
});
