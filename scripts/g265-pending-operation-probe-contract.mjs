import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {observePendingOperation,requireOperationDeadline,observeLoadedBeforeDurable} from './lib/g265-pending-operation-probe.mjs';
function clock(){
  let id=0;const timers=new Map(),events=[];
  return {events,timers,setTimer:fn=>{timers.set(++id,fn);return id;},clearTimer:key=>timers.delete(key),
    emit:(event,detail)=>events.push({event,detail}),tick(){const item=timers.entries().next().value;assert.ok(item);timers.delete(item[0]);item[1]();}};
}
const flush=async()=>{for(let i=0;i<8;i++)await Promise.resolve();};
{
  const c=clock();let calls=0;
  assert.equal(await observePendingOperation(async()=>42,{...c,probe:()=>{calls++;}}),42);
  assert.equal(calls,0);assert.equal(c.timers.size,0);assert.deepEqual(c.events,[]);
}
{
  const c=clock();let finish,settled=false,primaryCalls=0;
  const p=observePendingOperation(()=>{primaryCalls++;return new Promise(r=>finish=r);},{...c,probe:async()=>2}).then(v=>{settled=true;return v;});
  c.tick();await flush();
  assert.equal(settled,false,'independent probe must never substitute for primary result');
  assert.equal(primaryCalls,1);
  assert.deepEqual(c.events.map(x=>x.event),['WATCHDOG_BEGIN','PROBE_ACK']);
  finish('original SQL result');assert.equal(await p,'original SQL result');
  assert.equal(c.events.at(-1).event,'PRIMARY_SETTLED_AFTER_WATCHDOG');assert.equal(c.timers.size,0);
}
{
  const c=clock();let fail,finishProbe;
  const original=Error('original failure');
  const p=observePendingOperation(()=>new Promise((_,r)=>fail=r),{...c,probe:()=>new Promise(r=>finishProbe=r)});
  const rejected=assert.rejects(p,e=>e===original);
  c.tick();await flush();c.tick();
  assert.deepEqual(c.events.map(x=>x.event),['WATCHDOG_BEGIN','PROBE_DEADLINE']);
  fail(original);await rejected;finishProbe(2);await flush();
  assert.equal(c.events.at(-1).event,'PROBE_ACK');assert.equal(c.timers.size,0);
}
{
  const c=clock();let finish;const p=observePendingOperation(()=>new Promise(r=>finish=r),{...c,probe:async()=>{throw Error('CDP failure');}});
  c.tick();await flush();assert.equal(c.events.at(-1).event,'PROBE_ERROR');
  finish('primary');assert.equal(await p,'primary');
}
console.log('PASS G265_PENDING_PROBE_NO_RETRY_NO_SUBSTITUTION_OR_TIMEOUT_OVERRIDE');

// The independent observer still never settles its primary. The fixture's
// separate required deadline rejects a permanently pending operation once.
{
  const c=clock();let calls=0,expired=0,finish;
  const p=requireOperationDeadline(()=>{calls++;return new Promise(r=>finish=r);},{...c,phase:'4:loaded',limitMs:45000,onDeadline:()=>expired++});
  const rejected=assert.rejects(p,e=>e.code==='G265_REQUIRED_OPERATION_DEADLINE'&&e.phase==='4:loaded');
  await flush();c.tick();await rejected;
  assert.equal(calls,1);assert.equal(expired,1);assert.equal(c.timers.size,0);
  finish('late primary result');await flush();assert.equal(expired,1);
}
{
  const c=clock();let expired=0;
  assert.equal(await requireOperationDeadline(async()=>42,{...c,phase:'loaded',limitMs:45000,onDeadline:()=>expired++}),42);
  assert.equal(expired,0);assert.equal(c.timers.size,0);
  const original=Error('SQL failure');
  await assert.rejects(requireOperationDeadline(async()=>{throw original;},{...c,phase:'durable',limitMs:45000}),e=>e===original);
  assert.equal(c.timers.size,0);
}
console.log('PASS G265_REQUIRED_OPERATION_DEADLINE_FAIL_CLOSED_NO_RETRY');

// Read-only initial orchestration: exact receipt association, order and
// first-failure rejection. Synthetic callbacks, not a native browser pass.
{
  const calls=[],pages=['writer','stale','native'];
  const actual=await observeLoadedBeforeDurable(pages,{
    readLoaded:async page=>{calls.push('loaded:'+page);return {page,rows:[page]};},
    readDurable:async receipt=>{calls.push('durable:'+receipt.page);return {...receipt,hash:'hash:'+receipt.page};}
  });
  assert.deepEqual(calls,['loaded:writer','loaded:stale','loaded:native','durable:writer','durable:stale','durable:native']);
  assert.deepEqual(actual.map(x=>[x.page,x.rows[0],x.hash]),pages.map(p=>[p,p,'hash:'+p]));
}
{
  const calls=[],original=Error('stale renderer stalled');
  await assert.rejects(observeLoadedBeforeDurable(['writer','stale','native'],{
    readLoaded:async page=>{calls.push('loaded:'+page);if(page==='stale')throw original;return page;},
    readDurable:async receipt=>{calls.push('durable:'+receipt);return receipt;}
  }),e=>e===original);
  assert.deepEqual(calls,['loaded:writer','loaded:stale']);
}
{
  const calls=[],original=Error('durable oracle failed');
  await assert.rejects(observeLoadedBeforeDurable(['writer','stale','native'],{
    readLoaded:async page=>{calls.push('loaded:'+page);return page;},
    readDurable:async receipt=>{calls.push('durable:'+receipt);if(receipt==='stale')throw original;return receipt;}
  }),e=>e===original);
  assert.deepEqual(calls,['loaded:writer','loaded:stale','loaded:native','durable:writer','durable:stale']);
}
console.log('PASS G265_COLLECTION_INITIAL_LIVE_READS_BEFORE_DURABLE_NO_RETRY');

 // Execute the actual fixture deadline wrapper with controlled time; no native claim.
 const warroomSource=readFileSync(new URL('./g265-warroom-production-native-durable.mjs',import.meta.url),'utf8');
 const wrapperSource=warroomSource.slice(warroomSource.indexOf('const WARROOM_REQUIRED_PHASE_LIMIT_MS='),warroomSource.indexOf('\ntry {'));
 const buildWarroom=new Function('requireOperationDeadline','console',wrapperSource+'\nreturn {run:requiredWarroomPhase,timedOut:()=>warroomRequiredPhaseTimedOut};');
 {
   const c=clock(),events=[];let calls=0,late;
   const wrapper=buildWarroom((action,options)=>requireOperationDeadline(action,{...options,setTimer:c.setTimer,clearTimer:c.clearTimer}),{log:(...args)=>events.push(args)});
   const pending=wrapper.run('INSPECT_3',()=>{calls++;return new Promise(resolve=>late=resolve);});
   const rejected=assert.rejects(pending,e=>e.code==='G265_REQUIRED_OPERATION_DEADLINE'&&e.phase==='warroom:INSPECT_3');
   await flush();c.tick();await rejected;
   assert.equal(calls,1);assert.equal(wrapper.timedOut(),true);assert.equal(c.timers.size,0);
   late('late receipt');await flush();
   assert.deepEqual(events.map(e=>e[0]),['G265_WARROOM_REQUIRED_PHASE_BEGIN','G265_WARROOM_REQUIRED_PHASE_DEADLINE']);
 }
 {
   const c=clock(),events=[];
   const wrapper=buildWarroom((action,options)=>requireOperationDeadline(action,{...options,setTimer:c.setTimer,clearTimer:c.clearTimer}),{log:(...args)=>events.push(args)});
   assert.equal(await wrapper.run('INSPECT_1',async()=>42),42);assert.equal(wrapper.timedOut(),false);
   const original=Error('native failure');
   await assert.rejects(wrapper.run('SUBMIT',async()=>{throw original;}),e=>e===original);
   assert.deepEqual(events.map(e=>e[0]),['G265_WARROOM_REQUIRED_PHASE_BEGIN','G265_WARROOM_REQUIRED_PHASE_ACK','G265_WARROOM_REQUIRED_PHASE_BEGIN']);
   assert.equal(c.timers.size,0);
 }
 console.log('PASS G265_WARROOM_REQUIRED_DEADLINE_ACTUAL_WRAPPER');
