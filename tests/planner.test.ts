import assert from 'node:assert/strict';
import test from 'node:test';
import {parseTasks, agenda, alerts, due, type Task} from '../src/planner';

const x:Task={title:'Insho',subject:'Arab tili',kind:'work',date:'2027-01-01',time:'00:30',id:'1',done:false,lead:60};
const now=Date.parse('2026-12-31T19:00:00Z');
test('Toshkentda yil almashishi va aniq muddat',()=>{
  assert.equal(due(x), now+1800000);
  assert.deepEqual(agenda([x],now).today,[x]);
  assert.equal(agenda([x],due(x)+1).late.length,1);
});
test('Noto‘g‘ri soat va sana',()=>{
  for(const time of ['25:00','24:00','12:60','1:1','']) assert.ok(Number.isNaN(due({...x,time})));
  assert.ok(Number.isNaN(due({...x,date:'2027-02-29'})));
});
test('Kechikkan, bugungi va bajarilgan vazifalar ajratiladi',()=>{
  const old={...x,id:'2',date:'2026-12-31'}, done={...x,id:'3',done:true};
  assert.deepEqual(agenda([x,done,old],now),{open:[old,x],late:[old],today:[x],done:[done]});
});
test('Bajarilgan, o‘chirilgan va o‘tgan eslatmalar rejalashtirilmaydi',()=>{
  const list = alerts([x,{...x,done:true},{...x,lead:null},{...x,lead:1440}],now-3600000,'uz');
  assert.equal(list.length,1);
  assert.equal(list[0].at,now-1800000);
  assert.equal(alerts([x],now,'ru').length,0);
  assert.equal(alerts([{...x,lead:1440}],now-86400000,'ru')[0].at,due(x)-86400000);
});

test('Stored planner data survives valid reloads and rejects corrupt records safely', () => {
  assert.deepEqual(parseTasks(null), []);
  assert.deepEqual(parseTasks(JSON.stringify([x])), [x]);
  for (const data of [null, {}, [null], [x, x], [{...x, date:'2027-02-29'}],
    [{...x, title: {}}], [{...x, lead:-2}], [{...x, done:'false'}]]) {
    assert.throws(() => parseTasks(JSON.stringify(data)));
  }
  assert.throws(() => parseTasks('['));
});
