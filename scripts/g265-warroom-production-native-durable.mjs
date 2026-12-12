// G265 War Room: negative-first actual production UI handler, disposable real Chromium/SQL.js/IDB.
// This test MUST fail on the unguarded production writer; no opt-in adapter or player data.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import initSqlJs from 'sql.js';
import {observePendingOperation,requireOperationDeadline,observeLoadedBeforeDurable} from './lib/g265-pending-operation-probe.mjs';
const base=new URL(process.env.BASE_URL||'http://127.0.0.1:4173/');
assert.equal(base.hostname,'127.0.0.1');
const SQL=await initSqlJs();
const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
const context=await browser.newContext({serviceWorkers:'block'});
const bootReceipts=new WeakMap();
// Match the existing Collection/Weekly required phase budget. A CDP probe
// is diagnostic only; the required native receipt must arrive or fail closed.
const WARROOM_REQUIRED_PHASE_LIMIT_MS=45000;
let warroomRequiredPhaseTimedOut=false;
let inspectSequence=0;
async function requiredWarroomPhase(phase,action){
  console.log('G265_WARROOM_REQUIRED_PHASE_BEGIN',phase);
  const result=await requireOperationDeadline(action,{
    phase:'warroom:'+phase,limitMs:WARROOM_REQUIRED_PHASE_LIMIT_MS,
    onDeadline:error=>{
      warroomRequiredPhaseTimedOut=true;
      console.log('G265_WARROOM_REQUIRED_PHASE_DEADLINE',phase,error.code);
    }
  });
  console.log('G265_WARROOM_REQUIRED_PHASE_ACK',phase);
  return result;
}
try {
  await context.route('**/g265-warroom-production-disposable',route=>route.fulfill({
    status:200,contentType:'text/html',body:'<!doctype html><html><head><title>Disposable War Room</title></head><body><nav><button data-view="guide">Guide</button></nav><main></main></body></html>'
  }));
  async function tab(){
    const page=await context.newPage();
    // Fail on real Chromium page exceptions instead of silently waiting for a later ACK.
    page.on('pageerror',error=>console.error('G265_WARROOM_BROWSER_PAGEERROR',error?.stack||String(error)));
    page.on('console',message=>{if(/^G265_WARROOM_INSPECT_/.test(message.text()))console.log(message.text());});
    console.log('G265_WARROOM_PHASE_PAGE_GOTO_BEGIN');
    await page.goto(new URL('g265-warroom-production-disposable',base).href);
    console.log('G265_WARROOM_PHASE_PAGE_GOTO_ACK');
    await page.addScriptTag({url:new URL('node_modules/sql.js/dist/sql-wasm.js',base).href});
    console.log('G265_WARROOM_PHASE_PRODUCTION_BOOT_BEGIN');
    // Return the actual initialization receipt in the original renderer ACK;
    // another evaluate on live competing pages adds no evidence and can stall.
    const receipt=await requiredWarroomPhase('BOOT',()=>observePendingOperation(()=>page.evaluate(async()=>{
      const boot=window.initSqlJs;
      window.initSqlJs=()=>boot({locateFile:f=>'/node_modules/sql.js/dist/'+f});
      window.__db=await import('/assets/js/database.js');
      window.__g265Boot=await window.__db.initializeDatabase();
      (await import('/assets/js/g3-planning.js')).setupG3Pages();
      assertWarroom();
      function assertWarroom(){
        if(typeof document.getElementById('warroomForm')?.onsubmit!=='function')
          throw Error('G265_REAL_WARROOM_FORM_NOT_REACHABLE');
        if(!document.querySelector('[data-view="warroom"]'))
          throw Error('G265_WARROOM_NAV_NOT_REACHABLE');
      }
      return window.__g265Boot;
    }),{
      emit:(event,detail)=>console.log('G265_WARROOM_BOOT_DIAGNOSTIC_'+event,JSON.stringify(detail)),
      probe:async()=>{
        const session=await context.newCDPSession(page);
        try{
          const result=await session.send('Runtime.evaluate',{expression:'1+1',returnByValue:true,silent:true});
          if(result.exceptionDetails||result.result?.value!==2)throw Error('G265_WARROOM_CDP_CONTROL_INVALID');
          return 2;
        }finally{await session.detach();}
      }
    }));
    assert.equal(typeof receipt?.boot_persist_skipped,'boolean','G265_WARROOM_BOOT_RECEIPT_MISSING');
    bootReceipts.set(page,Object.freeze(receipt));
    console.log('G265_WARROOM_PHASE_PRODUCTION_BOOT_ACK');
    return page;
  }
  // G265 INSPECT_4 failed before renderer entry immediately after INSPECT_3
  // returned a large durable image. Separate live loaded SQL from the durable
  // oracle; retain each original contender, exact bytes and atomic IDB receipt.
  // This is a bounded orchestration candidate, not a proved Chromium root cause.
  let durableProbe=null;
  async function observeInspection(page,phase,operation){
    return observePendingOperation(operation,{
      emit:(event,detail)=>console.log('G265_WARROOM_INSPECT_DIAGNOSTIC_'+event,phase,JSON.stringify(detail)),
      probe:async()=>{
        const mark=(stage,detail={})=>console.log('G265_WARROOM_INSPECT_CONTROL',phase,stage,JSON.stringify(detail));
        void (async()=>{
          let control;
          try{
            mark('BROWSER_ATTACH_BEGIN');control=await browser.newBrowserCDPSession();mark('BROWSER_ATTACH_ACK');
            const version=await control.send('Browser.getVersion');mark('BROWSER_COMMAND_ACK',{protocolVersion:version.protocolVersion});
          }catch(error){mark('BROWSER_CONTROL_ERROR',{message:String(error?.message||error)});}
          finally{if(control)try{await control.detach();mark('BROWSER_DETACH_ACK');}catch(error){mark('BROWSER_DETACH_ERROR',{message:String(error?.message||error)});}}
        })();
        mark('PAGE_ATTACH_BEGIN');const session=await context.newCDPSession(page);mark('PAGE_ATTACH_ACK');
        try{
          mark('PAGE_EVALUATE_BEGIN');
          const response=await session.send('Runtime.evaluate',{expression:'1+1',returnByValue:true,silent:true});
          if(response.exceptionDetails||response.result?.value!==2)throw Error('G265_WARROOM_INSPECT_CDP_CONTROL_INVALID');
          mark('PAGE_EVALUATE_ACK');return 2;
        }finally{mark('PAGE_DETACH_BEGIN');await session.detach();mark('PAGE_DETACH_ACK');}
      }
    });
  }
  async function getDurableProbe(){
    if(durableProbe)return durableProbe;
    const probe=await context.newPage();
    probe.on('console',message=>{if(/^G265_WARROOM_INSPECT_/.test(message.text()))console.log(message.text());});
    await probe.goto(new URL('g265-warroom-production-disposable',base).href);
    const identity=await probe.evaluate(()=>({origin:location.origin,booted:typeof window.__db!=='undefined',indexedDB:typeof indexedDB!=='undefined'}));
    assert.deepEqual(identity,{origin:base.origin,booted:false,indexedDB:true},'G265_WARROOM_ORACLE_READ_ONLY_ORIGIN');
    durableProbe=probe;return probe;
  }
  async function inspectLoaded(page){
    const ordinal=++inspectSequence;
    const rows=await requiredWarroomPhase('INSPECT_'+ordinal+':loaded',async()=>{
      await page.bringToFront();
      console.log('G265_WARROOM_INSPECT_FOREGROUND_ACK',ordinal);
      return observeInspection(page,ordinal+':loaded',()=>page.evaluate(()=>{
        console.log('G265_WARROOM_INSPECT_LOADED_SQL_BEGIN');
        const rows=window.__db.rows('SELECT strategy_id,team_summary FROM weekly_strategy ORDER BY strategy_id');
        console.log('G265_WARROOM_INSPECT_LOADED_SQL_ACK');return rows;
      }));
    });
    return {ordinal,rows};
  }
  async function inspectDurable({ordinal,rows}){
    // Keep the original phase limit; no retry or cached result on failure.
    return requiredWarroomPhase('INSPECT_'+ordinal+':durable',async()=>{
      const probe=await getDurableProbe();
      await probe.bringToFront();
      const result=await observeInspection(probe,ordinal+':durable',()=>probe.evaluate(async()=>{
        console.log('G265_WARROOM_INSPECT_RENDERER_ENTER');
      const idb=await new Promise((resolve,reject)=>{
        const r=indexedDB.open('pokemon_sleep_ai_manager');
        r.onsuccess=()=>{console.log('G265_WARROOM_INSPECT_IDB_OPEN_ACK');resolve(r.result);};
        r.onblocked=()=>console.log('G265_WARROOM_INSPECT_IDB_OPEN_BLOCKED');
        r.onerror=()=>reject(r.error);
      });
      try {
        console.log('G265_WARROOM_INSPECT_TX_BEGIN');
        const data=await new Promise((resolve,reject)=>{
          const tx=idb.transaction(['database','metadata','snapshots'],'readonly');
          const b=tx.objectStore('database').get('primary');
          const v=tx.objectStore('metadata').get('revision:primary');
          const n=tx.objectStore('snapshots').count();
          tx.oncomplete=()=>{console.log('G265_WARROOM_INSPECT_TX_ACK');resolve({bytes:b.result,revision:v.result,snapshots:n.result});};
          tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
        });
        const bytes=new Uint8Array(data.bytes);
        console.log('G265_WARROOM_INSPECT_DIGEST_BEGIN');
        const digest=await crypto.subtle.digest('SHA-256',bytes);
        console.log('G265_WARROOM_INSPECT_DIGEST_ACK');
        const hash=Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');
        // Encode the exact native IDB bytes in bounded chunks instead of serializing
        // one JavaScript number per byte through Playwright's page.evaluate bridge.
        // Node independently reopens the decoded SQLite bytes below.
        console.log('G265_WARROOM_INSPECT_SERIALIZE_BEGIN',bytes.length);
        const chunks=[];
        for(let offset=0;offset<bytes.length;offset+=32768){
          chunks.push(btoa(String.fromCharCode(...bytes.subarray(offset,offset+32768))));
        }
        return {hash,revision:data.revision,snapshots:data.snapshots,rawChunks:chunks};
      } finally {idb.close();}
      }));
      assert.equal(result.hash,result.revision?.sha256,'G265_WARROOM_ORACLE_ATOMIC_SHA');
      console.log('G265_WARROOM_INSPECT_NODE_ACK',ordinal);
      return {...result,rows};
    });
  }
  async function inspect(page){
    // Preserve the original aggregate 45s limit for a single observation.
    return requiredWarroomPhase('INSPECT_SINGLE',async()=>inspectDurable(await inspectLoaded(page)));
  }
  async function submit(page,summary){
    return requiredWarroomPhase('SUBMIT',()=>page.evaluate(async summary=>{
      const form=document.getElementById('warroomForm');
      form.elements.namedItem('week_start').value='2026-11-16';
      form.elements.namedItem('team_summary').value=summary;
      try{
        await form.onsubmit({preventDefault(){},target:form});
        return {ok:true,rows:window.__db.rows('SELECT strategy_id,team_summary FROM weekly_strategy ORDER BY strategy_id')};
      }catch(e){
        return {ok:false,code:e?.code||e?.message||String(e),
          rows:window.__db.rows('SELECT strategy_id,team_summary FROM weekly_strategy ORDER BY strategy_id')};
      }
    },summary));
  }
  // G265: first establish one disposable, durable SQL.js seed in isolation.
  // A first-install bootstrap/one-time migration is not a competing writer.
  // Subsequent tabs must still start on a common native revision and prove
  // their real stale pre-SQL rejection; no CAS assertion is relaxed.
  // A fresh schema may require a second, one-time public-master migration.
  // Settle only before creating competing tabs; a repeated migration on a
  // stable image is a real boot defect and must fail, not be normalized.
  let stableBoot=false;
  for(let bootIndex=0;bootIndex<3;bootIndex++){
    const seed=await tab();
    const boot=bootReceipts.get(seed);
    // The real public-event bootstrap schedules a network refresh AFTER
    // initializeDatabase() returns. Complete that legitimate first-install
    // public-master write in the isolated seed, before any contender loads.
    // This does not suppress the production refresh or bypass native CAS.
    console.log('G265_WARROOM_PHASE_PUBLIC_MASTER_REFRESH_BEGIN',bootIndex);
    const refresh=await requiredWarroomPhase('SEED_REFRESH_'+bootIndex,()=>seed.evaluate(async()=>{
      const module=await import('/assets/js/public-event-master-bootstrap.js');
      return module.refreshPublicEventMasterForCurrentWeek();
    }));
    console.log('G265_WARROOM_PHASE_PUBLIC_MASTER_REFRESH_ACK',bootIndex,refresh?.status);
    assert.ok(['UPDATED','UNCHANGED'].includes(refresh.status),
      'G265_SEED_PUBLIC_MASTER_REFRESH_NOT_ACKNOWLEDGED:'+JSON.stringify(refresh));
    const seeded=await inspect(seed);
    assert.equal(seeded.hash,seeded.revision?.sha256,'G265_SEED_DURABLE_SHA');
    await seed.close();
    if(boot.boot_persist_skipped){stableBoot=true;break;}
  }
  assert.equal(stableBoot,true,'G265_BOOT_MIGRATION_DID_NOT_CONVERGE');
  const writer=await tab();
  const stale=await tab();
  // Neither contender may silently migrate/persist before native CAS begins.
  // Each receipt belongs to the original production initialization of this exact page.
  const contenderBoots=[writer,stale].map(p=>bootReceipts.get(p));
  assert.ok(contenderBoots.every(b=>b.boot_persist_skipped),
    'G265_COMPETING_BOOT_UNEXPECTED_PERSIST:'+JSON.stringify(contenderBoots));
  console.log('G265_WARROOM_PHASE_WRITER_INSPECT_BEGIN');
  console.log('G265_WARROOM_PHASE_STALE_INSPECT_BEGIN');
  // Both live reads precede any durable serialization during initial contention.
  // Preserve the original combined two-observation maximum (2 x 45s).
  const [before,staleBefore]=await requireOperationDeadline(()=>observeLoadedBeforeDurable([writer,stale],{
    readLoaded:inspectLoaded,readDurable:inspectDurable
  }),{phase:'warroom:INITIAL_PAIR',limitMs:2*WARROOM_REQUIRED_PHASE_LIMIT_MS,onDeadline:error=>{
    warroomRequiredPhaseTimedOut=true;
    console.log('G265_WARROOM_REQUIRED_PHASE_DEADLINE','INITIAL_PAIR',error.code);
  }});
  console.log('G265_WARROOM_PHASE_WRITER_INSPECT_ACK',before.hash,before.revision?.generation);
  console.log('G265_WARROOM_PHASE_STALE_INSPECT_ACK',staleBefore.hash,staleBefore.revision?.generation);
  assert.equal(before.hash,before.revision.sha256,'G265_WARROOM_INITIAL_SHA_PARITY');
  // G265: preserve the native pre-SQL CAS assertion while exposing a single
  // IndexedDB-transaction revision/SHA snapshot from both browser roles.
  // Never normalize, rebase, or retry a mismatched durable revision here.
  const initialEvidence={
    writer:{generation:before.revision?.generation,revisionSha:before.revision?.sha256,bytesSha:before.hash,rows:before.rows.length,snapshots:before.snapshots},
    stale:{generation:staleBefore.revision?.generation,revisionSha:staleBefore.revision?.sha256,bytesSha:staleBefore.hash,rows:staleBefore.rows.length,snapshots:staleBefore.snapshots}
  };
  console.log('G265_WARROOM_INITIAL_ATOMIC_REVISION_EVIDENCE',JSON.stringify(initialEvidence));
  assert.equal(staleBefore.hash,staleBefore.revision?.sha256,'G265_WARROOM_STALE_INITIAL_SHA_PARITY');
  assert.equal(staleBefore.revision.generation,before.revision.generation,
    'G265_WARROOM_INITIAL_REVISION_MISMATCH:'+JSON.stringify(initialEvidence));
  console.log('G265_WARROOM_PHASE_FRESH_PRODUCTION_SUBMIT_BEGIN');
  const ack=await submit(writer,'SYNTHETIC_WARROOM_NEWER');
  console.log('G265_WARROOM_PHASE_FRESH_PRODUCTION_SUBMIT_ACK',ack?.ok,ack?.code||'');
  assert.equal(ack.ok,true,'G265_WARROOM_PRODUCTION_FRESH_ACK_REQUIRED:'+JSON.stringify(ack));
  const durable=await inspect(writer);
  assert.equal(durable.hash,durable.revision.sha256,'G265_WARROOM_POST_ACK_SHA');
  assert.equal(durable.revision.generation,before.revision.generation+1);
  assert.equal(durable.snapshots,before.snapshots+1);
  // Reconstruct every original byte; never infer SQLite contents from SHA alone.
  const durableBytes=Uint8Array.from(durable.rawChunks.flatMap(chunk=>Array.from(Buffer.from(chunk,'base64'))));
  const independent=new SQL.Database(durableBytes);
  const values=independent.exec('SELECT team_summary FROM weekly_strategy')?.[0]?.values||[];
  independent.close();
  assert.ok(values.some(r=>r[0]==='SYNTHETIC_WARROOM_NEWER'));
  console.log('PASS G265_WARROOM_REAL_PRODUCTION_ACK_IDB_SHA_DURABLE_READBACK');
  const denied=await submit(stale,'SYNTHETIC_WARROOM_STALE');
  assert.equal(denied.ok,false,'G265_WARROOM_STALE_MUST_BE_DENIED_BEFORE_SQL');
  assert.ok(['SQLITE_PRIMARY_STALE_REVISION_RELOAD_REQUIRED','SQLITE_DIRECT_WRITE_UNVERIFIED_RELOAD_REQUIRED'].includes(denied.code),
    'G265_WARROOM_STALE_DENIAL_CODE:'+denied.code);
  assert.deepEqual(denied.rows,staleBefore.rows,'G265_WARROOM_STALE_SQL_MUST_BE_ZERO');
  const after=await inspect(stale);
  assert.equal(after.snapshots,durable.snapshots,'G265_WARROOM_STALE_SNAPSHOT_MUST_BE_ZERO');
  assert.equal(after.hash,durable.hash,'G265_WARROOM_STALE_NO_DURABLE_OVERWRITE');
  assert.deepEqual(after.rawChunks,durable.rawChunks,'G265_WARROOM_EXACT_IDB_BYTES_UNCHANGED');
  const retry=await submit(stale,'SYNTHETIC_WARROOM_BLIND_RETRY');
  assert.equal(retry.ok,false,'G265_WARROOM_STICKY_NO_BLIND_RETRY');
  const fresh=await tab();
  const readback=await inspect(fresh);
  assert.equal(readback.hash,durable.hash);
  assert.equal(readback.revision.generation,durable.revision.generation);
  assert.ok(readback.rows.some(r=>r.team_summary==='SYNTHETIC_WARROOM_NEWER'));
  console.log('PASS G265_WARROOM_PRODUCTION_STALE_PRE_SQL_ZERO_WRITE_AND_FRESH_RELOAD');
}finally{
  // Once a required operation expires, do not wait on the hung renderer via
  // context.close. Browser shutdown is attempted once; CI's process timeout
  // also bounds a stuck transport/cleanup. Never convert failure into PASS.
  if(warroomRequiredPhaseTimedOut){
    try{
      await requireOperationDeadline(()=>browser.close(),{
        phase:'warroom:TIMEOUT_BROWSER_CLOSE',limitMs:10000,
        onDeadline:error=>console.error('G265_WARROOM_TIMEOUT_CLEANUP_DEADLINE',error.code)
      });
    }catch(error){console.error('G265_WARROOM_TIMEOUT_CLEANUP_FAILED',error?.code||error?.message||String(error));}
  }else{
    try{await context.close();}finally{await browser.close();}
  }
}
