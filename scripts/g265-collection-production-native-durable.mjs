// G265 #861 — actual production Collection Target writer, not an opt-in adapter.
// Two real Chromium tabs, native Web Locks, production storage.js/database.js,
// IndexedDB primary revision + SHA CAS and independent SQL.js readback.
// Only disposable localhost / incognito browser state: never a player database.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import initSqlJs from 'sql.js';
import {observePendingOperation,requireOperationDeadline,observeLoadedBeforeDurable} from './lib/g265-pending-operation-probe.mjs';

const base=new URL(process.env.BASE_URL||'http://127.0.0.1:4173/');
assert.equal(base.hostname,'127.0.0.1');
const SQL=await initSqlJs();
// Use the bundled full Chromium new-headless runtime, not the standalone
// headless shell. All native storage and SQL assertions remain unchanged.
// This is a runtime candidate, not a retry or proven renderer root cause.
const browser=await chromium.launch({channel:'chromium',headless:true,args:['--no-sandbox']});
console.log('G265_NATIVE_BROWSER_RUNTIME',JSON.stringify({channel:'chromium',version:browser.version()}));
const context=await browser.newContext({serviceWorkers:'block'});
const tabs=[];
// Keep the actual production boot ACK on the Node side, associated with its
// exact Page. Do not redispatch to a potentially backgrounded renderer just
// to retrieve the already returned immutable initialization outcome.
const bootReceipts=new WeakMap();
// Shared across try/finally: timeout cleanup must see the actual bootstrap outcome.
let collectionBootstrapTimedOut=false;
let collectionInspectionTimedOut=false;
try{
  await context.route('**/g265-collection-production-disposable',route=>route.fulfill({
    status:200,contentType:'text/html',body:'<!doctype html><html><head><title>G265 disposable collection</title></head><body><nav><button data-view="guide">Guide</button></nav><main></main></body></html>'
  }));
  // G265: exact-head CI previously ran until its global 20-minute cancellation
  // after the second disposable seed closed. Fail closed at the FIRST missing
  // native browser bootstrap ACK instead of silently hanging; this does not
  // change Web Locks/IDB/SQLite assertions or increase the CI timeout.
  const BOOTSTRAP_PHASE_LIMIT_MS=45000;
  let newTabOrdinal=0;
  async function requiredBootstrapPhase(phase,action){
    console.log('G265_COLLECTION_BOOTSTRAP_'+phase+'_BEGIN');
    let timer;
    try{
      const result=await Promise.race([
        Promise.resolve().then(action),
        new Promise((_,reject)=>{
          timer=setTimeout(()=>{
            collectionBootstrapTimedOut=true;
            reject(Object.assign(new Error('G265_COLLECTION_BOOTSTRAP_PHASE_TIMEOUT:'+phase),
              {code:'G265_COLLECTION_BOOTSTRAP_PHASE_TIMEOUT',phase}));
          },BOOTSTRAP_PHASE_LIMIT_MS);
        })
      ]);
      console.log('G265_COLLECTION_BOOTSTRAP_'+phase+'_ACK');
      return result;
    }finally{clearTimeout(timer);}
  }
  async function newTab(){
    const id=++newTabOrdinal;
    const page=await requiredBootstrapPhase(id+'_NEW_PAGE',()=>context.newPage());
    tabs.push(page);
    page.on('console',message=>{if(message.text().startsWith('G265_COLLECTION_INSPECT_'))console.log(message.text());});
    page.on('crash',()=>console.log('G265_COLLECTION_BOOTSTRAP_'+id+'_PAGE_CRASH'));
    page.on('pageerror',error=>console.log('G265_COLLECTION_BOOTSTRAP_'+id+'_PAGE_ERROR',String(error?.message||error)));
    await requiredBootstrapPhase(id+'_GOTO',()=>page.goto(new URL('g265-collection-production-disposable',base).href));
    await requiredBootstrapPhase(id+'_SQLJS_SCRIPT',()=>page.addScriptTag({url:new URL('node_modules/sql.js/dist/sql-wasm.js',base).href}));
    const receipt=await requiredBootstrapPhase(id+'_PRODUCTION_INIT',()=>page.evaluate(async()=>{
      const boot=window.initSqlJs;
      if(typeof boot!=='function')throw new Error('G265_SQLJS_BROWSER_RUNTIME_MISSING');
      window.initSqlJs=()=>boot({locateFile:file=>'/node_modules/sql.js/dist/'+file});
      window.__g265Database=await import('/assets/js/database.js');
      window.__g265Boot=await window.__g265Database.initializeDatabase();
      const module=await import('/assets/js/g3-planning.js');
      module.setupG3Pages();
      if(typeof document.getElementById('collectionAddForm')?.onsubmit!=='function')
        throw new Error('G265_PRODUCTION_FORM_HANDLER_NOT_INSTALLED');
      return window.__g265Boot;
    }));
    assert.equal(typeof receipt?.boot_persist_skipped,'boolean','G265_COLLECTION_BOOT_RECEIPT_MISSING');
    bootReceipts.set(page,Object.freeze(receipt));
    return page;
  }
  // Keep loaded SQL on the original live contender; move the atomic durable
  // observation to an independent UI-free page in this same disposable origin.
  // No reload/rebase, write, retry or substituted result is permitted.
  let durableProbe=null;
  let inspectOrdinal=0;
  async function observeInspection(page,phase,action){
    // The observer deliberately does not settle the primary. Bound the
    // required caller separately using the existing bootstrap phase limit;
    // a stalled renderer must reject the fixture before the outer 120s kill.
    return requireOperationDeadline(()=>observePendingOperation(action,{
      emit:(event,detail)=>console.log('G265_COLLECTION_INSPECT_DIAGNOSTIC',phase,event,JSON.stringify(detail)),
      probe:async()=>{
        // Independent browser control distinguishes protocol-wide silence from
        // page-session attach/evaluate/detach stalls; never settles primary.
        const mark=(stage,detail={})=>console.log('G265_COLLECTION_INSPECT_CONTROL',phase,stage,JSON.stringify(detail));
        void (async()=>{
          let control;
          try{
            mark('BROWSER_ATTACH_BEGIN');
            control=await browser.newBrowserCDPSession();
            mark('BROWSER_ATTACH_ACK');
            const version=await control.send('Browser.getVersion');
            mark('BROWSER_COMMAND_ACK',{protocolVersion:version.protocolVersion});
          }catch(error){mark('BROWSER_CONTROL_ERROR',{message:String(error?.message||error)});}
          finally{if(control)try{await control.detach();mark('BROWSER_DETACH_ACK');}catch(error){mark('BROWSER_DETACH_ERROR',{message:String(error?.message||error)});}}
        })();
        mark('PAGE_ATTACH_BEGIN');
        const session=await context.newCDPSession(page);
        mark('PAGE_ATTACH_ACK');
        try{
          mark('PAGE_EVALUATE_BEGIN');
          const result=await session.send('Runtime.evaluate',{expression:'1+1',returnByValue:true,silent:true});
          if(result.exceptionDetails||result.result?.value!==2)throw Error('G265_COLLECTION_CDP_CONTROL_INVALID');
          mark('PAGE_EVALUATE_ACK');
          return 2;
        }finally{mark('PAGE_DETACH_BEGIN');await session.detach();mark('PAGE_DETACH_ACK');}
      }
    }),{phase:'collection-inspect:'+phase,limitMs:BOOTSTRAP_PHASE_LIMIT_MS,onDeadline:error=>{
      collectionInspectionTimedOut=true;
      console.log('G265_COLLECTION_INSPECT_REQUIRED_DEADLINE',phase,error.code);
    }});
  }
  async function getDurableProbe(){
    if(durableProbe)return durableProbe;
    const probe=await context.newPage();tabs.push(probe);
    probe.on('console',message=>{if(message.text().startsWith('G265_COLLECTION_INSPECT_'))console.log(message.text());});
    await probe.goto(new URL('g265-collection-production-disposable',base).href);
    const identity=await probe.evaluate(()=>({origin:location.origin,booted:typeof window.__g265Database!=='undefined',indexedDB:typeof indexedDB!=='undefined'}));
    assert.equal(identity.origin,base.origin,'G265_COLLECTION_ORACLE_SAME_ORIGIN');
    assert.equal(identity.booted,false,'G265_COLLECTION_ORACLE_NO_WRITER_BOOT');
    assert.equal(identity.indexedDB,true,'G265_COLLECTION_ORACLE_NATIVE_IDB');
    durableProbe=probe;
    return probe;
  }
  async function inspectLoaded(page){
    const id=++inspectOrdinal;
    console.log('G265_COLLECTION_INSPECT_BEGIN',id);
    await page.bringToFront();
    console.log('G265_COLLECTION_INSPECT_FOREGROUND_ACK',id);
    const loadedRows=await observeInspection(page,id+':loaded',()=>page.evaluate(()=>{
      console.log('G265_COLLECTION_INSPECT_LOADED_ENTER');
      const loadedRows=window.__g265Database?.rows('SELECT target_id,species FROM collection_targets ORDER BY target_id')??null;
      console.log('G265_COLLECTION_INSPECT_LOADED_RETURN');
      return loadedRows;
    }));
    console.log('G265_COLLECTION_INSPECT_LOADED_NODE_ACK',id);
    return {id,loadedRows};
  }
  async function inspectDurable({id,loadedRows}){
    const probe=await getDurableProbe();
    const durable=await observeInspection(probe,id+':durable',()=>probe.evaluate(async()=>{
      console.log('G265_COLLECTION_INSPECT_IDB_ENTER');
      const idb=await new Promise((resolve,reject)=>{
        const request=indexedDB.open('pokemon_sleep_ai_manager');
        request.onsuccess=()=>{console.log('G265_COLLECTION_INSPECT_IDB_OPEN_ACK');resolve(request.result);};
        request.onblocked=()=>console.log('G265_COLLECTION_INSPECT_IDB_OPEN_BLOCKED');
        request.onerror=()=>reject(request.error);
      });
      try{
        const result=await new Promise((resolve,reject)=>{
          const tx=idb.transaction(['database','metadata','snapshots'],'readonly');
          const bytes=tx.objectStore('database').get('primary');
          const revision=tx.objectStore('metadata').get('revision:primary');
          const snapshotCount=tx.objectStore('snapshots').count();
          tx.oncomplete=()=>{console.log('G265_COLLECTION_INSPECT_IDB_TX_ACK');resolve({bytes:bytes.result,revision:revision.result,snapshotCount:snapshotCount.result});};
          tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
        });
        if(!(result.bytes instanceof ArrayBuffer))throw new Error('G265_PRIMARY_ARRAYBUFFER_MISSING');
        const bytes=new Uint8Array(result.bytes);
        console.log('G265_COLLECTION_INSPECT_DIGEST_BEGIN');
        const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
        console.log('G265_COLLECTION_INSPECT_DIGEST_ACK');
        const hash=Array.from(digest,b=>b.toString(16).padStart(2,'0')).join('');
        const durable={revision:result.revision,hash,snapshotCount:result.snapshotCount,
          // Lossless 32 KiB chunks avoid massive per-byte Playwright serialization.
          rawBytesBase64:(()=>{const chunks=[];for(let offset=0;offset<bytes.length;offset+=32768){const slice=bytes.subarray(offset,offset+32768);let binary='';for(let i=0;i<slice.length;i++)binary+=String.fromCharCode(slice[i]);chunks.push(btoa(binary));}return chunks;})()};
        console.log('G265_COLLECTION_INSPECT_IDB_RETURN');
        return durable;
      }finally{idb.close();}
    }));
    console.log('G265_COLLECTION_INSPECT_DURABLE_NODE_ACK',id);
    assert.equal(durable.hash,durable.revision?.sha256,'G265_COLLECTION_ORACLE_ATOMIC_SHA');
    return {...durable,loadedRows};
  }
  async function inspect(page){
    return inspectDurable(await inspectLoaded(page));
  }
  async function submit(page,species){
    return page.evaluate(async value=>{
      const form=document.getElementById('collectionAddForm');
      form.elements.namedItem('species').value=value;
      try{
        await form.onsubmit({preventDefault(){},target:form});
        return {ok:true,rows:window.__g265Database.rows('SELECT target_id,species FROM collection_targets ORDER BY target_id')};
      }catch(error){
        return {ok:false,code:error?.code||error?.message||String(error),
          rows:window.__g265Database.rows('SELECT target_id,species FROM collection_targets ORDER BY target_id')};
      }
    },species);
  }
  // G265: bootstrap the disposable SQL.js schema in an isolated seed tab
  // before opening competing writer/stale tabs. A fresh first-install boot
  // can persist its seed and a subsequent migration; those legitimate boot
  // writes must not be mistaken for a cross-tab stale CAS overwrite.
  // Do not change or relax the writer/stale native revision assertions below.
  // A fresh schema may require a second, one-time public-master migration.
  // Settle only before creating competing tabs; a repeated migration on a
  // stable image is a real boot defect and must fail, not be normalized.
  let stableBoot=false;
  for(let bootIndex=0;bootIndex<3;bootIndex++){
    console.log('G265_COLLECTION_PHASE_SEED_TAB_BEGIN',bootIndex);
    const seed=await newTab();
    console.log('G265_COLLECTION_PHASE_SEED_TAB_ACK',bootIndex);
    const boot=bootReceipts.get(seed);
    // G265 #892 post-merge recovery: production Public Event Master refresh can
    // commit asynchronously after SQLite initialization returns. Complete the
    // real authorized refresh and its durable IDB ACK in the isolated seed
    // BEFORE either competing loaded tab exists. Do not normalize revisions,
    // remove the actual stale-CAS checks, or bypass native storage admission.
    console.log('G265_COLLECTION_PHASE_SEED_REFRESH_BEGIN',bootIndex);
    const refresh=await seed.evaluate(async()=>{
      const module=await import('/assets/js/public-event-master-bootstrap.js');
      return module.refreshPublicEventMasterForCurrentWeek();
    });
    console.log('G265_COLLECTION_PHASE_SEED_REFRESH_ACK',bootIndex,refresh.status);
    assert.ok(['UPDATED','UNCHANGED'].includes(refresh.status),
      'G265_COLLECTION_SEED_PUBLIC_MASTER_REFRESH_NOT_ACKNOWLEDGED:'+JSON.stringify(refresh));
    console.log('G265_COLLECTION_PHASE_SEED_IDB_INSPECT_BEGIN',bootIndex);
    const seeded=await inspect(seed);
    console.log('G265_COLLECTION_PHASE_SEED_IDB_INSPECT_ACK',bootIndex);
    assert.equal(seeded.hash,seeded.revision?.sha256,'G265_SEED_DURABLE_SHA');
    console.log('G265_COLLECTION_PHASE_SEED_CLOSE_BEGIN',bootIndex);
    await seed.close();
    console.log('G265_COLLECTION_PHASE_SEED_CLOSE_ACK',bootIndex);
    if(boot.boot_persist_skipped){stableBoot=true;break;}
  }
  assert.equal(stableBoot,true,'G265_BOOT_MIGRATION_DID_NOT_CONVERGE');
  const writer=await newTab();
  const stale=await newTab();
  // Neither contender may silently migrate/persist before native CAS begins.
  const contenderBoots=[writer,stale].map(p=>bootReceipts.get(p));
  assert.ok(contenderBoots.every(b=>b.boot_persist_skipped),
    'G265_COMPETING_BOOT_UNEXPECTED_PERSIST:'+JSON.stringify(contenderBoots));
  // A separate, UI-free production storage binding proves native stale CAS
  // even if an unrelated page-local sticky guard rejects the UI earlier.
  const nativeProbe=await context.newPage();tabs.push(nativeProbe);
  nativeProbe.on('console',message=>{if(message.text().startsWith('G265_COLLECTION_INSPECT_'))console.log(message.text());});
  await nativeProbe.goto(new URL('g265-collection-production-disposable',base).href);
  await nativeProbe.evaluate(async()=>{
    window.__g265Storage=await import('/assets/js/storage.js');
    await window.__g265Storage.loadDatabaseBytes();
  });
  // Diagnose the exact durable revision after each tab's boot, without assuming
  // that separate asynchronous initialization paths share one generation.
  // This is an observation-only probe: no synthetic write or retry is allowed.
  // Initial contenders are all booted and no fixture mutation has begun.
  // The failure log repeatedly stopped on the second loaded read immediately
  // after a durable oracle dispatch. Complete the original live loaded reads
  // first, then one independent atomic IDB observation per receipt. No boot
  // receipt, cached data, reload or retry may replace these live reads.
  const [before,staleBefore,nativeBefore]=await observeLoadedBeforeDurable(
    [writer,stale,nativeProbe],{readLoaded:inspectLoaded,readDurable:inspectDurable});

  const revisionEvidence={
    writer:{generation:before.revision?.generation,revisionSha:before.revision?.sha256,bytesSha:before.hash,loadedRows:before.loadedRows.length},
    stale:{generation:staleBefore.revision?.generation,revisionSha:staleBefore.revision?.sha256,bytesSha:staleBefore.hash,loadedRows:staleBefore.loadedRows.length},
    probe:{generation:nativeBefore.revision?.generation,revisionSha:nativeBefore.revision?.sha256,bytesSha:nativeBefore.hash,loadedRows:nativeBefore.loadedRows?.length??null}
  };
  console.log('G265_INITIAL_DURABLE_ATOMIC_REVISION_EVIDENCE',JSON.stringify(revisionEvidence));
  assert.equal(before.hash,before.revision?.sha256,'G265_INIT_PRIMARY_RAW_REVISION_SHA');
  assert.equal(staleBefore.hash,staleBefore.revision?.sha256,'G265_STALE_INIT_PRIMARY_RAW_REVISION_SHA');
  assert.equal(nativeBefore.hash,nativeBefore.revision?.sha256,'G265_PROBE_INIT_PRIMARY_RAW_REVISION_SHA');
  assert.equal(staleBefore.revision?.generation,before.revision.generation,
    'G265_INITIAL_REVISION_MISMATCH:'+JSON.stringify(revisionEvidence));
  assert.equal(staleBefore.hash,before.hash);
  const accepted=await submit(writer,'SYNTHETIC_G265_ACK');
  assert.equal(accepted.ok,true,JSON.stringify(accepted));
  assert.equal(accepted.rows.length,before.loadedRows.length+1);
  const committed=await inspect(writer);
  assert.equal(committed.hash,committed.revision?.sha256,'G265_POST_ACK_NATIVE_SHA_READBACK');
  assert.equal(committed.revision.generation,before.revision.generation+1,'G265_MONOTONIC_REVISION_ACK');
  assert.equal(committed.loadedRows.length,before.loadedRows.length+1);
  assert.equal(committed.snapshotCount,before.snapshotCount+1,'G265_ONE_ACK_SNAPSHOT');
  const nativeStale=await nativeProbe.evaluate(async()=>{
    try{await window.__g265Storage.withPrimarySqliteMutationLock(async()=>{
      throw Error('G265_UNEXPECTED_NATIVE_LEASE_GRANT');
    });return 'G265_UNEXPECTED_NATIVE_LEASE_GRANT';}
    catch(error){return error.code||error.message;}
  });
  assert.equal(nativeStale,'SQLITE_PRIMARY_STALE_REVISION_RELOAD_REQUIRED',
    'G265_REAL_STORAGE_NATIVE_STALE_REVISION_MUST_REFUSE_LEASE');
  console.log('PASS G265_COLLECTION_REAL_STORAGE_NATIVE_CAS_STALE_REVISION_REJECTED');
  // A separate SQL.js connection must independently read the acknowledged IDB bytes.
  const durableDb=new SQL.Database(Uint8Array.from(committed.rawBytesBase64.flatMap(chunk=>Array.from(atob(chunk),character=>character.charCodeAt(0)))));
  const durableRows=durableDb.exec('SELECT species FROM collection_targets ORDER BY species')?.[0]?.values||[];
  durableDb.close();
  assert.ok(durableRows.some(r=>r[0]==='SYNTHETIC_G265_ACK'),'G265_DURABLE_SQLJS_READBACK_ROW');
  console.log('PASS G265_COLLECTION_PRODUCTION_NATIVE_WRITER_ACK_AND_IDB_SHA_REVISION');
  // Stale loaded DB may not snapshot, BEGIN SQL or overwrite a later durable image.
  const rejected=await submit(stale,'SYNTHETIC_G265_STALE');
  assert.equal(rejected.ok,false,'G265_STALE_PRODUCTION_HANDLER_MUST_REJECT');
  // The actual page must deny before SQL. A prior independent uncertain
  // page-local writer can refuse even earlier than native revision admission;
  // the UI-free real storage probe above must independently prove stale CAS.
  assert.ok(['SQLITE_PRIMARY_STALE_REVISION_RELOAD_REQUIRED',
    'SQLITE_DIRECT_WRITE_UNVERIFIED_RELOAD_REQUIRED'].includes(rejected.code),
    'G265_PRODUCTION_STALE_PRE_SQL_DENIAL:'+rejected.code);
  assert.deepEqual(rejected.rows,staleBefore.loadedRows,'G265_STALE_LOADED_SQLITE_MUST_BE_UNTOUCHED');
  const afterDenied=await inspect(stale);
  assert.equal(afterDenied.revision.generation,committed.revision.generation);
  assert.equal(afterDenied.hash,committed.hash);
  assert.equal(afterDenied.snapshotCount,committed.snapshotCount,'G265_STALE_MUST_NOT_SNAPSHOT');
  assert.deepEqual(afterDenied.rawBytesBase64,committed.rawBytesBase64,'G265_STALE_MUST_NOT_OVERWRITE_IDB_PRIMARY');
  const retry=await submit(stale,'SYNTHETIC_G265_BLIND_RETRY');
  assert.equal(retry.ok,false,'G265_STALE_MUST_HOLD_NO_BLIND_RETRY');
  assert.ok(['SQLITE_DIRECT_WRITE_UNVERIFIED_RELOAD_REQUIRED','SQLITE_PRIMARY_MUTATION_UNVERIFIED_RELOAD_REQUIRED'].includes(retry.code),retry.code);
  const afterRetry=await inspect(stale);
  assert.equal(afterRetry.hash,committed.hash);
  assert.equal(afterRetry.snapshotCount,committed.snapshotCount);
  console.log('PASS G265_COLLECTION_PRODUCTION_STALE_PRE_SQL_ZERO_SNAPSHOT_PERSIST_STICKY');
  const fresh=await newTab();
  const independentlyLoaded=await inspect(fresh);
  assert.equal(independentlyLoaded.hash,committed.hash);
  assert.equal(independentlyLoaded.revision.generation,committed.revision.generation);
  assert.ok(independentlyLoaded.loadedRows.some(r=>r.species==='SYNTHETIC_G265_ACK'));
  assert.ok(!independentlyLoaded.loadedRows.some(r=>r.species==='SYNTHETIC_G265_STALE'));
  console.log('PASS G265_COLLECTION_PRODUCTION_NATIVE_TWO_TAB_CAS_DURABLE_FRESH_RELOAD');
}finally{
  // A timed-out Playwright command must not keep the job alive during cleanup.
  // Closing the owning Browser terminates all disposable tabs; on the normal
  // path retain the original per-tab cleanup for independent positive tests.
  if(!collectionBootstrapTimedOut&&!collectionInspectionTimedOut)await Promise.all(tabs.map(p=>p.close().catch(()=>{})));
  await browser.close();
}
