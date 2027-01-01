import assert from 'node:assert/strict';
import test from 'node:test';
import { demoState } from '../src/demo';
import { usableState } from '../src/snapshot';

const state = demoState(Date.parse('2026-12-28T17:00:00+05:00'), 'uz');
test('Full and empty schedules remain usable', () => {
  assert.ok(usableState(state));
  assert.ok(usableState({...state, days:[], changes:[], sites:[]}));
});
test('A partial refresh or bad cache cannot replace a usable snapshot', () => {
  const d = state.days[0];
  for (const value of [null, {}, {...state, sites:[null]}, {...state, changes:[{}]},
      {...state, days:[{...d, date:'2026-02-30'}]}, {...state, days:[{...d, lessons:[{...d.lessons[0], start:'bad'}]}]}]) {
    assert.equal(usableState(value), false);
  }
});

test('Noto‘g‘ri ta’til belgisi darsni yashirib qo‘ymasligi kerak', () => {
  const day = {...state.days[0]};
  assert.ok(usableState({...state, days:[{...day, holiday:''}]}));
  for (const holiday of [false, undefined, {}]) {
    assert.equal(usableState({...state, days:[{...day, holiday}]}), false);
    assert.equal(usableState({...state, changes:[{...state.changes[0], holiday}]}), false);
  }
});
