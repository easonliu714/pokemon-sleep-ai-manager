// Negative-first diagnostic: exact pinned product source excerpts, not a production fix or native test.
// Run from a Git checkout that contains the pinned blobs: node docs/governance/diagnostics/manual-save-reload-negative-probe.mjs
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const pins={"manual":"4d467a285d736094782943db58d5d91ff5af4e04","core":"7e342c77c373d7575b87a8e879f81342a5b71697"};
function readBlob(sha){const b=execFileSync('git',['cat-file','blob',sha],{maxBuffer:1024*1024});const actual=createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');if(actual!==sha)throw new Error('blob pin mismatch');return b.toString('utf8');}
function probe(manual,core) {
  const check=(ok,message)=>{if(!ok)throw new Error(message);};
  const m=manual.split('\n'), c=core.split('\n');
  const guardSource=m.slice(265,290).join('\n').replace('export function','function');
  const helperSource=m.slice(8,10).join('\n');
  check(guardSource.startsWith('function createManualSaveReconciliationGuard(){')&&guardSource.endsWith('}')&&helperSource.includes('const clone')&&helperSource.includes('const text'),'guard source shape drift');
  const factory=new Function(helperSource+'\n'+guardSource+'\nreturn createManualSaveReconciliationGuard;')();
  const receipt={group_id:'fixture-g',analysis_id:'fixture-a',revision_no:1,source_image_ref:'fixture-img'};
  let writes=0;
  const results=[];
  const test=(name,fn)=>{fn();results.push({name,status:'PASS'});};
  const guard=factory();
  test('uncertain result retains original receipt',()=>{const r=guard.run(receipt,()=>({ok:false,reconciliation_required:true}));check(r.reconciliation_required===true&&guard.getHold(receipt.group_id)?.analysis_id===receipt.analysis_id,'hold lost');});
  test('same instance denies retry without executing writer',()=>{const r=guard.run(receipt,()=>{writes++;return {ok:true};});check(r.status==='MANUAL_SAVE_RECONCILIATION_REQUIRED'&&writes===0,'same-instance retry admitted');});
  test('fresh instance reproduces missing hold and admits retry',()=>{const fresh=factory();check(fresh.getHold(receipt.group_id)===null,'unexpected durable hold');const r=fresh.run(receipt,()=>{writes++;return {ok:true};});check(r.ok===true&&writes===1,'expected session guard loss not reproduced');});
  test('thrown writer remains sticky',()=>{const g=factory();g.run(receipt,()=>{throw new Error('fixture');});check(g.getHold(receipt.group_id)?.status==='MANUAL_SAVE_RECONCILIATION_REQUIRED','exception hold lost');});
  test('definite pre-write rejection clears in-memory hold',()=>{const g=factory();g.run(receipt,()=>({ok:false,status:'STALE_REVISION'}));check(g.getHold(receipt.group_id)===null,'definite rejection remains held');});
  test('separate group is not blocked by original group hold',()=>{const r=guard.run({...receipt,group_id:'fixture-other'},()=>({ok:true}));check(r.ok===true&&guard.getHold(receipt.group_id)!==null,'per-group isolation failed');});
  const groupSource=c.slice(181,188).join('\n');
  const writerSource=c.slice(244,263).join('\n');
  check(groupSource.startsWith('function createGroup(')&&writerSource.startsWith('function replaceActiveDraft(')&&writerSource.endsWith('}'),'core source shape drift');
  check(c[6]==='const groups=new Map();'&&c[8]==='let groupSequence=0;'&&c[183].includes('Date.now()'),'core identity shape drift');
  const coreFactory=new Function('clock',[
    c.slice(6,9).join('\n'),c.slice(26,29).join('\n'),
    'const Date={now:()=>clock};',
    'const analysisTargetIdentityKey=()=>null; const trace=()=>{};',
    // nowIso is intentionally supplied as a deterministic fixture; actual writer and group allocator are unchanged.
    groupSource,c[188],writerSource,
    'return {create:()=>{const g=createGroup({status:"active"});activeGroupId=g.id;return clone(g);},write:replaceActiveDraft,read:()=>clone(activeGroup()),size:()=>groups.size};'
  ].join('\n'));
  // Date constructor is used by the exact source nowIso; provide fixed time through a constructor shim.
  const executable=(clock)=> {
    const patchedBody=[c.slice(6,9).join('\n'),c[26],c[28],
      'const nowIso=()=>new globalThis.Date(clock).toISOString(); const Date={now:()=>clock};',
      'const analysisTargetIdentityKey=()=>null; const trace=()=>{};',
      groupSource,c[188],writerSource,
      'return {create:()=>{const g=createGroup({status:"active"});activeGroupId=g.id;return clone(g);},write:replaceActiveDraft,read:()=>clone(activeGroup()),size:()=>groups.size};'].join('\n');
    return new Function('clock',patchedBody)(clock);
  };
  const before=executable(1000), first=before.create();
  test('core receipt reflects in-memory draft mutation only',()=>{const r=before.write({nickname:'fixture-edited'},{captureReceipt:true});check(r.draft.nickname==='fixture-edited'&&before.read().draft.nickname==='fixture-edited'&&before.size()===1,'in-memory receipt mismatch');});
  const after=executable(2000);
  test('fresh core instance has no prior group or draft',()=>{check(after.size()===0&&after.read()===null,'unexpected persisted group');const next=after.create();check(next.id!==first.id&&next.draft.nickname===undefined,'fresh generated group incorrectly reuses previous identity or draft');});
  return {outcome:'REPRODUCED_SESSION_GUARD_AND_DRAFT_LOSS',results,scope:'Exact source function excerpts executed in isolated synthetic state. No browser reload, full module, real SQLite/IDB, production writer, Android or durable ACK was tested.'};
}
console.log(JSON.stringify(probe(readBlob(pins.manual),readBlob(pins.core)),null,2));
