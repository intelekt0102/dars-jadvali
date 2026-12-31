import assert from 'node:assert/strict';
import test from 'node:test';
import { planStorage } from '../src/planStorage';
import type { Task } from '../src/planner';
import { SessionWrites } from '../src/session';

const task: Task = { id:'a', title:'Insho', subject:'Til', kind:'work', date:'2027-01-11', time:'12:00', done:false, lead:60 };
function device() {
  const data = new Map<string,string>();
  const db = {
    async getItem(k:string) { return data.get(k) ?? null; },
    async setItem(k:string,v:string) { data.set(k,v); },
    async removeItem(k:string) { data.delete(k); },
  };
  return { db, plans:planStorage(db) };
}

test('Restart, signed_out and re-login preserve only the matching site and login', async () => {
  const { db, plans } = device();
  await plans.select('uz',' user ');
  await plans.setTasks([task]);
  assert.deepEqual(await planStorage(db).tasks(), [task]);
  await plans.release();
  await plans.select('ru','user');
  assert.deepEqual(await plans.tasks(), []);
  await plans.release();
  await plans.select('uz','other');
  assert.deepEqual(await plans.tasks(), []);
  await plans.setTasks([{...task, title:'Other'}]);
  await plans.release(true);
  await plans.select('uz','other');
  assert.deepEqual(await plans.tasks(), []);
  await plans.release();
  await plans.select('uz','user');
  assert.deepEqual(await plans.tasks(), [task]);
});

test('Demo is disposable and legacy records are not assigned to a new login', async () => {
  const { db, plans } = device();
  await db.setItem('planner-v1',JSON.stringify([task]));
  assert.deepEqual(await plans.tasks(), [task]);
  await plans.release();
  await plans.startDemo();
  assert.deepEqual(await plans.tasks(), []);
  await plans.setTasks([task]);
  await plans.release();
  await plans.startDemo();
  assert.deepEqual(await plans.tasks(), []);
  await plans.release();
  await plans.select('uz','new');
  assert.deepEqual(await plans.tasks(), []);
  assert.equal(await db.getItem('planner-v1'),JSON.stringify([task]));
});

test('Expired writes cannot change another plan and bad data is reported', async () => {
  const { plans } = device();
  const writes = new SessionWrites();
  await plans.select('uz','one');
  const stale = writes.current;
  await writes.reset(async () => { await plans.release(); await plans.select('uz','two'); });
  await writes.run(() => plans.setTasks([task]),stale);
  assert.deepEqual(await plans.tasks(), []);
  await plans.setTasks([task, task]);
  await assert.rejects(plans.tasks());
});
