// Offline notification tests. tsx loads the actual module against fake device services.
const assert = require("node:assert/strict");
const Module=require('node:module');
const base=process.cwd()+'/src/';
const {demoState}=require(base+'demo.ts');
const original=Module._load;
const steps=[],scheduled=new Set(),events={};
let fail=false,lastChange=0,lastMessage=0,lastAdmin=0,refresh=0,failures=0,token='demo1',savedCount=0,pushes=0;
Date.now = () => Date.parse('2026-12-28T16:52:00+05:00');
const state=demoState(Date.now(),'uz');
const n={
 setNotificationHandler(){},getPermissionsAsync:async()=>({granted:true}),
 scheduleNotificationAsync:async({identifier})=>{if(fail)throw Error('local error');steps.push('add');scheduled.add(identifier)},
 SchedulableTriggerInputTypes:{DATE:'date'},getAllScheduledNotificationsAsync:async()=>[...scheduled].map(identifier=>({identifier})),
 cancelScheduledNotificationAsync:async id=>{steps.push('cancel');scheduled.delete(id)},
 cancelAllScheduledNotificationsAsync:async()=>{steps.push('clear');scheduled.clear()},
 registerTaskAsync: async()=>{}, getDevicePushTokenAsync:async()=>({data:'device1'}),
 addPushTokenListener:f=>{events.token=f;return {remove(){}}}
};
class ApiError extends Error{constructor(code){super(code);this.code=code}}
const saved={settings:async()=>({started:true,changes:true}),lang:async()=>'uz',tasks:async()=>[],demo:async()=>false,
 lastChange:async()=>lastChange,setLastChange:async x=>lastChange=x,lastMessage:async()=>lastMessage,setLastMessage:async x=>lastMessage=x,
 lastAdmin:async()=>lastAdmin,setLastAdmin:async x=>lastAdmin=x,setState:async()=>{savedCount++}};
const api={state:async()=>{refresh++;if(failures-->0)throw new ApiError('offline');return state},push:async()=>{pushes++}};
let widget;
const mocked={'expo-background-task':{},'expo-notifications':n,'expo-task-manager':{defineTask:(id,f)=>events[id]=f},'react-native':{Platform:{OS:'android'}},'./widget':{updateWidget(value){widget=value}},'./store':{api,ApiError,saved,token:{get:async()=>token}}};
Module._load=function(key,...rest){return Object.hasOwn(mocked,key)?mocked[key]:original.call(this,key,...rest)};
const m=require(base+'notify.ts');
Module._load=original;
(async()=>{
 await m.reschedule(state);assert(scheduled.size>1);steps.length=0;
 await m.reschedule(state);assert.equal(steps.length,0);
 scheduled.delete([...scheduled][0]);scheduled.add('stale');fail=true;
 await assert.rejects(m.reschedule(state));assert(scheduled.has('stale'));
 fail=false;await m.reschedule(state);assert.deepEqual(steps,['add','cancel']);
 fail=true;await assert.rejects(m.handleChanges(state,true));assert.equal(lastChange,0);
 const inbox={...state,messages:{unread:2,last:4},admin:{waiting:1,last:7}};
 await assert.rejects(m.handleMessages(inbox,true));assert.equal(lastMessage,0);
 await assert.rejects(m.handleAdmin(inbox,true));assert.equal(lastAdmin,0);
 fail=false;await m.handleChanges(state,true);assert.equal(lastChange,1);
 await m.handleMessages(inbox,true);await m.handleAdmin(inbox,true);assert.equal(lastMessage,4);assert.equal(lastAdmin,7);
 await m.startPush();await m.startPush();assert.equal(pushes,1);
 const origTimer=global.setTimeout;global.setTimeout=(f,t)=>origTimer(f,0);
 failures=2;await events['push-sync']();assert.equal(refresh,3);assert.equal(savedCount,1);
 global.setTimeout=origTimer;
 api.state=async()=>{token='demo2';return state};await events['push-sync']();assert.equal(savedCount,1);
 const {writes}=require(base+'session.ts');
 const session=writes.current;
 const newer={...state,now:'2026-12-28T17:00:00+05:00'};
 saved.state=async()=>newer;
 await m.rescheduleCurrent(session,null);
 assert.equal(widget,newer);
 await writes.reset(async()=>{});
 await m.reschedule(null);assert.equal(scheduled.size,0);
 await m.rescheduleCurrent(session,state);
 await m.rescheduleCurrent(session,null);
 assert.equal(widget,null);assert.equal(scheduled.size,0);
 console.log("PASS simulated Android delivery, recovery, expiry and account changes");
})().catch(e=>{console.error(e);process.exitCode=1})
