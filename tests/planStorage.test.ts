import { TEXTS } from '../src/texts';
import assert from 'node:assert/strict';
import test from 'node:test';
import { planStorage } from '../src/planStorage';
import type { Task } from '../src/planner';
import { SessionWrites } from '../src/session';

const task: Task = { id:'a', title:'Insho', subject:'Til', kind:'work', date:'2027-01-11', time:'12:00', done:false, lead:60 };
function device() {
  const data = new Map<string,string>();
  const db = {
    async getAllKeys() { return [...data.keys()]; },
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

test('Login follows server case folding and retains mixed-case v2 records', async () => {
  const { plans, db } = device();
  await db.setItem('planner-v2:["uz","Ali@example.test"]',JSON.stringify([task]));
  await plans.select('uz',' ali@example.test ');
  assert.deepEqual(await plans.tasks(), [task]);
  await plans.setTasks([{...task, done:true}]);
  await plans.release();
  await plans.select('uz','ALI@example.test');
  assert.equal((await plans.tasks())[0].done,true);
});

for (const detached of ['uz','ru'] as const) {
  test('Linked logins share a plan, then detach ' + detached, async () => {
    const { plans, db } = device();
    await plans.select('uz','Ali');
    await plans.setTasks([task]);
    await plans.link('ru','Student');
    await plans.release();
    const next = planStorage(db);
    await next.select('ru','STUDENT');
    assert.deepEqual(await next.tasks(), [task]);
    await next.unlink(detached);
    await next.release();
    const login = {uz:'ali',ru:'student'};
    await next.select(detached,login[detached]);
    assert.deepEqual(await next.tasks(), []);
    await next.release();
    const other = detached === 'ru' ? 'uz' : 'ru';
    await next.select(other,login[other]);
    assert.deepEqual(await next.tasks(), [task]);
  });
}

test('Invalid active pointer cannot block logout or delete another plan', async () => {
  const { plans, db } = device();
  await plans.select('uz','one');
  await plans.setTasks([task]);
  for (const bad of ['broken','planner-v2:bad','planner-v3:bad']) {
    await db.setItem('planner-active', bad);
    await assert.rejects(plans.tasks());
    await plans.release(true);
    assert.equal(await db.getItem('planner-active'), null);
  }
  await plans.select('uz','one');
  assert.deepEqual(await plans.tasks(), [task]);
});

test('Both account deletion dialogs disclose local plan deletion', () => {
  assert.match(TEXTS.uz.deleteText,/telefondagi.*Reja.*o‘ch/i);
  assert.match(TEXTS.ru.deleteText,/план.*телефон.*удал/i);
});

test('Case variants migrate without losing colliding tasks or restoring erased ones', async () => {
  const { db, plans } = device();
  await db.setItem('planner-v2:["uz","Ali"]', JSON.stringify([task]));
  await db.setItem('planner-v2:["uz","ali"]', JSON.stringify([{ ...task, title:'Other' }]));
  await plans.select('uz','ALI');
  const items = await plans.tasks();
  assert.deepEqual(items.map(t => t.title).sort(), ['Insho','Other']);
  assert.notEqual(items[0].id, items[1].id);
  await plans.link('ru','another');
  await plans.release(true);
  for (const site of ['ru','uz'] as const) {
    await plans.select(site,site === 'ru' ? 'another' : 'ali');
    assert.deepEqual(await plans.tasks(), []);
    await plans.release();
  }
});
