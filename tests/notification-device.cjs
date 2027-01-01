// Offline notification tests. tsx loads the actual module against fake device services.
const assert = require("node:assert/strict");
const Module=require('node:module');
const platform = process.argv[2] || 'android';
assert.ok(['android', 'ios'].includes(platform));
const registered = [];
const base=process.cwd()+'/src/';
const {demoState}=require(base+'demo.ts');
const original=Module._load;
const steps=[],scheduled=new Set(),events={};
let fail=false,lastChange=0,lastMessage=0,lastAdmin=0,refresh=0,failures=0,token='demo1',savedCount=0,pushes=0;
Date.now = () => Date.parse('2026-12-28T16:52:00+05:00');
const state=demoState(Date.now(),'uz');
const shown=[];
let response=null;
const n={
 addNotificationResponseReceivedListener:fn=>{events.tap=fn;return {remove(){delete events.tap}}},
 getLastNotificationResponse:()=>response,
 clearLastNotificationResponse:()=>{response=null},
 setNotificationHandler(){},getPermissionsAsync:async()=>({granted:true}),
 scheduleNotificationAsync:async({identifier,content})=>{if(fail)throw Error('local error');shown.push({identifier,content});steps.push('add');scheduled.add(identifier)},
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
const api={state:async()=>{refresh++;if(failures-->0)throw new ApiError('offline');return state},push:async value=>{registered.push(value);pushes++}};
let widget;
const mocked={'expo-background-task':{},'expo-notifications':n,'expo-task-manager':{defineTask:(id,f)=>events[id]=f},'react-native':{Platform:{OS:platform}},'./widget':{updateWidget(value){widget=value}},'./store':{api,ApiError,saved,token:{get:async()=>token}}};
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
 const news={...state,messages:{unread:1,last:5,announcement:5,reply:0,preview:'Ertaga uchrashuv'}};
 fail=true;await assert.rejects(m.handleMessages(news,true));assert.equal(lastMessage,4);
 fail=false;shown.length=0;
 await m.handleMessages(news,false);await m.handleMessages(news,true);
 assert.equal(shown.length,1);assert.equal(shown[0].content.body,'Ertaga uchrashuv');
 assert.equal(shown[0].identifier,'announcement');
 await m.handleMessages({...state,messages:{unread:2,last:7,announcement:6,reply:7}},true);
 assert.deepEqual(shown.slice(1).map(r=>r.identifier),['announcement','reply']);
 assert.ok(shown.slice(1).every(r=>r.content.body==='O‘qish uchun ilovani oching.'));
 let opened=0;
 const tap=identifier=>({notification:{request:{identifier}}});
 response=tap('announcement');
 const stop=m.watchInbox(()=>opened++);
 assert.equal(response,null);assert.equal(opened,1);
 events.tap(tap('lesson'));assert.equal(opened,1);
 events.tap(tap('reply'));assert.equal(opened,2);
 stop();assert.equal(events.tap,undefined);
 n.getPermissionsAsync=async()=>({granted:false});
 await m.handleMessages({...state,messages:{unread:1,last:8,announcement:8,preview:'hidden'}},true);
 assert.equal(shown.length,3);
 n.getPermissionsAsync=async()=>({granted:true});
 await m.startPush();await m.startPush();assert.equal(pushes,1);
 const address = value => platform === 'ios' ? 'ios:' + value : value;
 assert.deepEqual(registered, [address('device1')]);
 const stopTokens=m.watchPushToken();
 events.token({data:'device2'});
 await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(registered, [address('device1'),address('device2')]);
 stopTokens();
 const origTimer=global.setTimeout;global.setTimeout=(f,t)=>origTimer(f,0);
 failures=2;await events['push-sync']();assert.equal(refresh,3);assert.equal(savedCount,1);
 if (platform === 'ios') {
   const stateRequest=api.state, clock=Date.now;
   let elapsed=0;
   const timeouts=[];
   Date.now=()=>clock()+elapsed;
   global.setTimeout=(fn,ms)=>{elapsed+=ms;return origTimer(fn,0)};
   api.state=async(_,lang,seconds)=>{timeouts.push(seconds);elapsed+=seconds*1000;throw new ApiError('offline')};
   await events['push-sync']();
   assert.deepEqual(timeouts,[8,8,5]);
   assert.equal(elapsed,24000);
   Date.now=clock;
   api.state=stateRequest;
 }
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
 console.log("PASS simulated", platform, "delivery, token rotation, recovery, expiry and account changes");
})().catch(e=>{console.error(e);process.exitCode=1})
