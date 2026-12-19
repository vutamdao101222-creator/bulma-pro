// Offline behavioural checks. No network or device connections are made.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const strip = require('node:module').stripTypeScriptTypes;
function load(file, names, scope={}) {
  const raw = fs.readFileSync(path.resolve(__dirname,'../src',file),'utf8');
  // The two pure TypeScript modules use only named imports. All runtime imports are injected below.
  const body = raw.replace(/^import (?:type )?\{[^}]+\} from '[^']+';/gm,'').replace(/^export /gm,'');
  const js = strip ? strip(body) : require('typescript').transpileModule(body,{
    compilerOptions:{target:require('typescript').ScriptTarget.ES2022},
  }).outputText;
  return Function(...Object.keys(scope),'"use strict";\n'+js+'\nreturn {'+names+'};')(...Object.values(scope));
}
const {ControlQueue,commandFor,readMode,levelAt,smartCommands} = load('screens/bulma/control.ts',
  'ControlQueue,commandFor,readMode,levelAt,smartCommands');
const base = {id:'d',name:'Bulma Max',model:'Bulma Max',kind:'air',online:true,power:true,
  powerReported:true,childLock:false,led:false,fanLevel:1};
const mode = value => ({key:'mode',value});
const next = () => new Promise(resolve => setImmediate(resolve));
function harness(t,initial=base,ms=8000) {
  const requests = [], ui = [];
  const q = new ControlQueue(initial,(type,value,signal) => new Promise((resolve,reject) =>
    requests.push({type,value,signal,resolve,reject})),v => ui.push(v),ms);
  t.after(() => q.dispose());
  return {q,requests,ui,last:() => ui.at(-1)};
}
test('maps only verified commands, including boolean false',() => {
  for (const level of [1,2,3]) assert.deepEqual(commandFor(mode(level)),{type:'fanLevel',value:level});
  for (const key of ['led','power','lock']) assert.deepEqual(commandFor({key,value:false}),{type:key,value:false});
  for (const raw of ['auto','night']) assert.equal(commandFor(mode(raw)),smartCommands[raw]);
  for (const raw of [null,0,-1,4,NaN,'3.4','OFF']) assert.equal(readMode(raw),undefined);
  assert.equal(readMode(' 3 '),3);
  assert.equal(readMode('AUTO'),'auto');
  assert.equal(readMode('night'),'night');
});
test('swipe uses thirds of the measured row and clamps the two ends',() => {
  assert.deepEqual([-3,0,99,100,199,200,302].map(x => levelAt(x,300)),[1,1,1,2,2,3,3]);
  assert.equal(levelAt(2,0),undefined);
  assert.equal(levelAt(NaN,300),undefined);
});
test('optimistic selection is synchronous, REST alone and unrelated snapshots never confirm',async t => {
  const {q,requests,last} = harness(t);
  q.request(mode(2));
  assert.deepEqual(last().pending.mode,{target:mode(2),phase:'sending'});
  assert.equal(requests.length,0);
  await next();
  requests[0].resolve('k');
  await next();
  assert.equal(last().pending.mode.phase,'waiting');
  q.sync({...base,pm25:83});
  q.sync({...base,id:'other',fanLevel:2});
  assert.equal(last().pending.mode.phase,'waiting');
  q.sync({...base,fanLevel:'2'});
  assert.deepEqual(last().pending,{});
});
test('a matching report can precede the REST response',async t => {
  const {q,requests,last} = harness(t);
  q.request(mode(3));
  await next();
  q.sync({...base,fanLevel:3});
  assert.equal(last().pending.mode.phase,'sending');
  requests[0].resolve();
  await next();
  assert.deepEqual(last().pending,{});
});
test('multiple choices coalesce, old level cannot replace latest, repeated tap does not duplicate',async t => {
  const {q,requests,last} = harness(t);
  q.request(mode(2)); await next();
  q.request(mode(1)); q.request(mode(3)); q.request(mode(3));
  assert.equal(last().pending.mode.target.value,3);
  requests[0].resolve(); await next();
  assert.deepEqual(requests.map(r=>r.value),[2,3]);
  q.sync({...base,fanLevel:2});
  requests[1].resolve(); await next();
  assert.equal(last().pending.mode.target.value,3);
  q.sync({...base,fanLevel:3});
  q.request(mode(3)); await next();
  assert.equal(requests.length,2);
  assert.deepEqual(last().pending,{});
});
test('a new choice supersedes a previously written mode still awaiting hardware',async t => {
  const {q,requests,last} = harness(t);
  q.request(mode(2)); await next(); requests[0].resolve(); await next();
  q.request(mode(3)); await next(); requests[1].resolve(); await next();
  q.sync({...base,fanLevel:2});
  assert.equal(last().pending.mode.target.value,3);
  q.sync({...base,fanLevel:3}); assert.deepEqual(last().pending,{});
});
test('old network failure does not cancel a newer distinct intent',async t => {
  const {q,requests,last} = harness(t);
  q.request(mode(2)); await next(); q.request(mode(3));
  requests[0].reject(new Error('offline')); await next();
  assert.equal(requests[1].value,3);
  assert.equal(last().pending.mode.target.value,3);
});
test('403 rolls back, reports the problem and never retries',async t => {
  const {q,requests,last} = harness(t);
  q.request(mode(2)); await next(); q.request(mode(3));
  requests[0].reject(new Error('COMMAND_WRITE_403')); await next();
  assert.deepEqual(last().pending,{});
  assert.match(last().message,/quyền/); assert.equal(requests.length,1);
});
test('no write for offline, locked and unmapped controls; unknown power stays optimistic',async t => {
  for (const d of [{...base,online:false},{...base,childLock:true},{...base,power:false}]) {
    const {q,requests,last} = harness(t,d);
    q.request(mode(2)); await next(); assert.ok(last().message);assert.equal(requests.length,0);
  }
  {
    const {q,requests} = harness(t,{...base,powerReported:false});
    q.request(mode(2)); await next(); assert.equal(requests.length,1);
  }
  const {q,requests} = harness(t,{...base,led:undefined,childLock:undefined});
  for (const value of ['auto','night']) if (!smartCommands[value]) q.request(mode(value));
  q.request({key:'lock',value:true}); q.request({key:'led',value:true}); await next();
  assert.equal(requests.length,0);
});
test('LED and speed run independently, power-off removes queued changes',async t => {
  const {q,requests,last} = harness(t);
  q.request({key:'led',value:true}); q.request(mode(2)); await next();
  assert.ok(last().pending.led && last().pending.mode);
  q.request(mode(3)); q.request({key:'power',value:false});await next();
  requests.forEach(r=>r.resolve()); await next();
  assert.deepEqual(requests.map(r=>r.type),['led','fanLevel','power']);
  q.sync({...base,power:false});
  assert.deepEqual(last().pending,{});
});
test('lock state prevents other writes and permits unlock',async t => {
  const {q,requests,last} = harness(t);
  q.request({key:'lock',value:true});q.request(mode(3));await next();
  requests[0].resolve();await next();q.sync({...base,childLock:true});
  q.request(mode(2));q.request({key:'lock',value:false});await next();
  assert.deepEqual(requests.map(r=>r.value),[true,false]);
  requests[1].resolve();await next();q.sync(base);assert.deepEqual(last().pending,{});
});
test('timeout aborts an unfinished request and ignores its later callback',async t => {
  const {q,requests,last,ui} = harness(t,base,20);
  q.request(mode(3));await new Promise(r=>setTimeout(r,50));
  assert.ok(requests[0].signal.aborted);assert.deepEqual(last().pending,{});assert.match(last().message,/xác nhận/);
  const n=ui.length; requests[0].resolve();await next();assert.equal(ui.length,n);
});
test('teardown and disconnect ignore stale callbacks',async t => {
  const {q,requests,ui,last} = harness(t);
  q.request(mode(2));await next();
  q.sync({...base,online:false});assert.deepEqual(last().pending,{});
  assert.ok(requests[0].signal.aborted);
  q.sync(base);q.request(mode(3));await next();q.dispose();
  const n=ui.length; requests[1].reject(new Error('late'));await next();assert.equal(ui.length,n);
  q.request(mode(1));await next();assert.equal(requests.length,2);
});

function fakeService() {
  const watchers=new Map(),writes=[],events=[],errors=[];
  const auth={currentUser:{uid:'u',getIdToken:async ()=>'fake-token'}};
  const api = load('services/devices.ts','subscribeToUserDevices,sendDeviceCommand',{
    auth,database:{},ref:(_,key)=>key,push:()=>({key:'key'}),get:()=>{},update:()=>{},serverTimestamp:()=>0,
    onValue:(key,cb,fail) => {watchers.set(key,{cb,fail});return ()=>watchers.delete(key);},
    fetch:async (url,options) => {writes.push({url,...options});return {ok:true};},
  });
  const publish=(key,value) => watchers.get(key)?.cb({val:()=>value});
  const start=()=>api.subscribeToUserDevices('u',rows=>events.push(rows),e=>errors.push(e));
  const seed = id => {
    for (const [k,v] of Object.entries({meta:{name:'Bulma Max'},name:null,model:null,
      status:{online:true,power:true,fanLevel:2,led:false,childLock:false},telemetry:{pm25:37,filterLife:0}}))
      publish('devices/'+id+'/'+k,v);
  };
  return {api,auth,events,errors,watchers,writes,publish,start,seed};
}
test('only linked devices emit, unrelated data is ignored, unlink and listener errors clean up',() => {
  const {watchers,publish,events,errors,start,seed}=fakeService();
  const stop=start();
  publish('users/u/devices',{d:{},x:false});seed('d');
  assert.equal(watchers.size,6);
  assert.equal(watchers.has('devices/d'),false);
  assert.equal(watchers.has('devices/d/commands'),false);
  const d=events.at(-1)[0];
  assert.equal(d.pm25,37);assert.equal(d.filterLife,0);assert.equal(d.led,false);
  const count=events.length;
  publish('devices/d/telemetry',{pm25:37,filterLife:0,updatedAt:45});
  publish('users/u/devices',{d:{role:'owner'}});
  assert.equal(events.length,count);
  publish('devices/d/telemetry',{pm25:0,filterLife:23});assert.equal(events.at(-1)[0].pm25,0);
  publish('devices/d/status',{online:true});assert.equal(events.at(-1)[0].powerReported,false);
  const stale=watchers.get('devices/d/status').cb;
  publish('users/u/devices',{z:{}});seed('z');
  stale({val:()=>({online:true,power:true})});
  assert.deepEqual(events.at(-1).map(x=>x.id),['z']);
  watchers.get('users/u/devices').fail(new Error('no rights'));
  assert.equal(errors.length,1);assert.deepEqual(events.at(-1),[]);
  stop();assert.equal(watchers.size,0);
});
test('REST format, account mismatch, invalid number and cancellation',async () => {
  const {api,writes,auth}=fakeService();
  const send=api.sendDeviceCommand;
  await assert.rejects(send('u','d','fanLevel',NaN),/INVALID_COMMAND/);
  await assert.rejects(send('bad','d','power',true),/AUTH_USER_CHANGED/);
  const c=new AbortController();c.abort();await assert.rejects(send('u','d','power',true,c.signal),/CANCELLED/);
  assert.equal(writes.length,0);
  assert.equal(await send('u','d','fanLevel',3),'key');
  assert.equal(writes[0].method,'PUT');
  assert.match(writes[0].url,/devices\/d\/commands\/key\.json/);
  assert.deepEqual(JSON.parse(writes[0].body),{type:'fanLevel',value:3,requestedBy:'u',requestedAt:{'.sv':'timestamp'},status:'pending'});
  auth.currentUser.getIdToken=async()=>{auth.currentUser=null;return 'old-token';};
  await assert.rejects(send('u','d','lock',true),/AUTH_USER_CHANGED/);
  assert.equal(writes.length,1);
});
