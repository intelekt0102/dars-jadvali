import { TEXTS } from '../src/texts';
import assert from 'node:assert/strict';
import test from 'node:test';
import { planStorage, sessionPlans } from '../src/planStorage';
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
  await assert.rejects(plans.tasks());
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

test('Missing owner never exposes or overwrites legacy data', async () => {
  const { db, plans } = device();
  await db.setItem('planner-v1', JSON.stringify([task]));
  await db.setItem('planner-owners', '{broken');
  await assert.rejects(plans.select('uz', 'one'));
  await assert.rejects(plans.tasks());
  await assert.rejects(plans.setTasks([]));
  await plans.release(true);
  assert.equal(await db.getItem('planner-v1'), JSON.stringify([task]));
});

test('Broken directory does not interrupt login or allow legacy access after restart', async () => {
  const { db } = device();
  await db.setItem('planner-v1', JSON.stringify([task]));
  await db.setItem('planner-owners', '{');
  const session = sessionPlans(db);
  const writes = new SessionWrites();
  await writes.reset(async () => {
    assert.equal(await session.select('uz','one'), null);
    await db.setItem('token', 'new-session');
  });
  assert.equal(await db.getItem('token'), 'new-session');
  assert.equal(await session.demo(), false);
  const restarted = sessionPlans(db);
  await assert.rejects(restarted.tasks());
  await assert.rejects(restarted.setTasks([]));
  await restarted.release(true);
  assert.equal(await db.getItem('planner-v1'), JSON.stringify([task]));
  await db.removeItem('planner-owners');
  assert.deepEqual(await session.select('uz','two'), []);
});

test('A corrupt pointer does not interrupt either site transition or logout', async () => {
  const { db } = device();
  const session = sessionPlans(db);
  for (const link of [true, false]) {
    await session.select('uz','one');
    await db.setItem('planner-active','wrong');
    const ok = link ? await session.link('ru','student') : await session.unlink('ru');
    assert.equal(ok,false);
    await assert.rejects(session.tasks());
    await session.release(false);
    assert.equal(await db.getItem('planner-active'),null);
  }
});

test('Failed pointer removal blocks stale reads in demo and real sessions, even on restart', async () => {
  const { db } = device();
  const session = sessionPlans(db);
  await session.select('uz','one');
  await session.setTasks([task]);
  const remove = db.removeItem;
  db.removeItem = async key => {
    if (key === 'planner-active') throw new Error('read only');
    await remove(key);
  };
  assert.equal(await session.release(false), false);
  for (const demo of [true,false]) {
    assert.equal(await (demo ? session.startDemo() : session.select('uz','two')), null);
    const restored = sessionPlans(db);
    assert.equal(await restored.demo(), demo);
    await assert.rejects(restored.tasks());
    await assert.rejects(restored.setTasks([]));
    assert.equal(await restored.release(true), false);
  }
  db.removeItem = remove;
  assert.deepEqual(await session.select('uz','one'), [task]);
});

test('Failed plan erase reports failure without blocking logout', async () => {
  const { db } = device();
  const session = sessionPlans(db);
  await session.select('uz','one');
  const remove = db.removeItem;
  db.removeItem = async key => {
    if (key.startsWith('planner-v3:')) throw new Error('unavailable');
    await remove(key);
  };
  assert.equal(await session.release(true),false);
  assert.equal(await db.getItem('planner-active'),null);
});

test('A failed owner update also blocks background writes through a valid pointer', async () => {
  const { db } = device();
  const session = sessionPlans(db);
  assert.deepEqual(await session.select('uz','one'), []);
  await session.setTasks([task]);
  const set = db.setItem;
  db.setItem = async (k,v) => {
    if (k === 'planner-owners') throw new Error('read only');
    return set(k,v);
  };
  assert.equal(await session.link('ru','second'),false);
  const background = sessionPlans(db);
  await assert.rejects(background.tasks());
  await assert.rejects(background.setTasks([]));
  await background.release(false);
  db.setItem = set;
  assert.deepEqual(await session.select('uz','one'), [task]);
});
