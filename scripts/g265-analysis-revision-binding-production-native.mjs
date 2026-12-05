// Actual production ESM + native Chromium Web Locks/IndexedDB + SQL.js.
// Disposable localhost only; no player database or opt-in writer.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import initSqlJs from 'sql.js';
const base=new URL(process.env.BASE_URL||'http://127.0.0.1:4173/');
assert.equal(base.hostname,'127.0.0.1');
const SQL=await initSqlJs();
const browser=await chromium.launch({channel:'chromium',headless:true,args:['--no-sandbox']});
const context=await browser.newContext({serviceWorkers:'block'});
const endpoint=new URL('g265-revision-binding-disposable',base).href;
const receipts=new WeakMap();
try{
  await context.route('**/g265-revision-binding-disposable',r=>r.fulfill({status:200,contentType:'text/html',body:'<!doctype html><title>Disposable revision binding</title>'}));
  async function tab(seed=false){
    const page=await context.newPage();await page.goto(endpoint);
    page.on('console',m=>{if(m.text().startsWith('G265_BINDING_NATIVE_'))console.log(m.text());});
    await page.addScriptTag({url:new URL('node_modules/sql.js/dist/sql-wasm.js',base).href});
    const receipt=await page.evaluate(async seed=>{
      const boot=window.initSqlJs;window.initSqlJs=()=>boot({locateFile:f=>'/node_modules/sql.js/dist/'+f});
      window.__db=await import('/assets/js/database.js');
      const bootReceipt=await window.__db.initializeDatabase();
      window.__identity=await import('/assets/js/analysis-target-identity.js');
      await import('/assets/js/per-image-runtime-context-v042733.js');
      await import('/assets/js/revision-bound-target-context-v042734.js');
      window.__revision=await import('/assets/js/analysis-revision-store.js');
      window.__guard=await import('/assets/js/sqlite-direct-write-window-guard.js');
      let refreshed=null;
      if(seed)refreshed=await (await import('/assets/js/public-event-master-bootstrap.js')).refreshPublicEventMasterForCurrentWeek();
      return {boot:bootReceipt,refreshed};
    },seed);
    assert.equal(typeof receipt.boot?.boot_persist_skipped,'boolean');
    if(seed)assert.ok(['UPDATED','UNCHANGED'].includes(receipt.refreshed?.status));
    receipts.set(page,receipt);
    return page;
  }
  let stable=false;
  for(let i=0;i<3;i++){const seed=await tab(true);stable=receipts.get(seed).boot.boot_persist_skipped;await seed.close();if(stable)break;}
  assert.equal(stable,true,'G265_BINDING_NATIVE_SEED_CONVERGENCE');
  const writer=await tab(),stale=await tab();
  assert.ok([writer,stale].every(p=>receipts.get(p).boot.boot_persist_skipped));
  const probe=await context.newPage();await probe.goto(endpoint);
  assert.deepEqual(await probe.evaluate(()=>({origin:location.origin,booted:typeof window.__db!=='undefined'})),{origin:base.origin,booted:false});
  function read(db,table,query){
    return db.exec("SELECT name FROM sqlite_master WHERE type='table' AND name='"+table+"'").length
      ?db.exec(query)?.[0]?.values||[]:[];
  }
  async function durable(){
    await probe.bringToFront();
    const data=await probe.evaluate(async()=>{
      const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('pokemon_sleep_ai_manager');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
      try{
        const v=await new Promise((resolve,reject)=>{
          const tx=db.transaction(['database','metadata','snapshots'],'readonly');
          const raw=tx.objectStore('database').get('primary'),rev=tx.objectStore('metadata').get('revision:primary'),count=tx.objectStore('snapshots').count();
          tx.oncomplete=()=>resolve({bytes:raw.result,revision:rev.result,snapshots:count.result});tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
        });
        if(!(v.bytes instanceof ArrayBuffer))throw Error('G265_BINDING_NATIVE_PRIMARY_MISSING');
        const bytes=new Uint8Array(v.bytes),digest=await crypto.subtle.digest('SHA-256',bytes);
        const chunks=[];for(let i=0;i<bytes.length;i+=32768)chunks.push(btoa(String.fromCharCode(...bytes.subarray(i,i+32768))));
        return {hash:Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join(''),revision:v.revision,snapshots:v.snapshots,chunks};
      }finally{db.close();}
    });
    assert.equal(data.hash,data.revision?.sha256);
    const db=new SQL.Database(Uint8Array.from(data.chunks.flatMap(x=>Array.from(Buffer.from(x,'base64')))));
    try{return {hash:data.hash,revision:data.revision,snapshots:data.snapshots,
      revisions:read(db,'image_analysis_revision',"SELECT analysis_id,image_sha256 FROM image_analysis_revision WHERE analysis_type='g265-binding' ORDER BY image_sha256"),
      bindings:read(db,'image_analysis_target_binding','SELECT analysis_id,target_mode,capture_group_id FROM image_analysis_target_binding ORDER BY analysis_id')};}
    finally{db.close();}
  }
  async function loaded(page){
    await page.bringToFront();return page.evaluate(()=>{
      const db=window.__db;
      const read=(table,sql)=>db.rows("SELECT name FROM sqlite_master WHERE type='table' AND name=?",[table]).length?db.rows(sql):[];
      return {revisions:read('image_analysis_revision',"SELECT analysis_id,image_sha256 FROM image_analysis_revision WHERE analysis_type='g265-binding' ORDER BY image_sha256"),
        bindings:read('image_analysis_target_binding','SELECT analysis_id,target_mode,capture_group_id FROM image_analysis_target_binding ORDER BY analysis_id'),
        guard:window.__guard.getSqliteDirectWriteGuardStatus().status};
    });
  }
  async function save(page,hash,{mode='new',dropAck=false,replay=false}={}){
    await page.bringToFront();
    return page.evaluate(async({hash,mode,dropAck,replay})=>{
      const target=window.__identity,original=target.createNewPokemonAnalysisContext(),other=target.createNewPokemonAnalysisContext();
      let exact=mode==='missing'?null:mode==='invalid-existing'?{mode:'existing',target_pokemon_id:'g265-no-such-pokemon',target_pokemon_instance_id:'g265-missing-instance'}:original;
      window.PokemonSleepPerImageRuntimeContextV042733={getState:()=>({selected_count:2}),contextForItem:id=>id===hash?exact:null};
      target.setActiveAnalysisTargetContext(other);
      let nativeComplete=0;
      const nativeTransaction=IDBDatabase.prototype.transaction;
      if(dropAck)IDBDatabase.prototype.transaction=function(...args){
        const tx=nativeTransaction.apply(this,args),stores=typeof args[0]==='string'?[args[0]]:Array.from(args[0]);
        if(args[1]==='readwrite'&&stores.includes('database')&&!nativeComplete){
          Object.defineProperty(tx,'oncomplete',{configurable:true,get(){return null;},set(callback){
            if(typeof callback!=='function')throw Error('G265_BINDING_NATIVE_ACK_CALLBACK_MISSING');
            tx.addEventListener('complete',()=>{
              nativeComplete++;console.log('G265_BINDING_NATIVE_COMMIT_WITHOUT_ACK');
              Object.defineProperty(tx,'error',{configurable:true,value:null});
              queueMicrotask(()=>tx.dispatchEvent(new Event('error')));
            },{once:true});
          }});
        }
        return tx;
      };
      try{
        const pending=window.__revision.saveAnalysisRevision({imageSha256:hash,analysisType:'g265-binding',result:{synthetic:true}});
        exact=other;target.setActiveAnalysisTargetContext(other);
        const saved=await pending;
        if(replay)window.dispatchEvent(new CustomEvent('pokemon-sleep:analysis-revision-saved',{detail:saved}));
        return {ok:true,saved,original:original.capture_group_id,nativeComplete};
      }catch(e){return {ok:false,code:e.code||e.message,nativeComplete,original:original.capture_group_id};}
      finally{IDBDatabase.prototype.transaction=nativeTransaction;}
    },{hash,mode,dropAck,replay});
  }
  const initial=await durable(),staleBefore=await loaded(stale);
  const a=await save(writer,'a'.repeat(64),{replay:true});
  assert.equal(a.ok,true,JSON.stringify(a));assert.equal(a.saved.identity_binding_status,'BOUND_ATOMIC');
  assert.equal(a.saved.identity_context.capture_group_id,a.original);
  const first=await durable();
  assert.equal(first.revision.generation,initial.revision.generation+1);
  assert.equal(first.snapshots,initial.snapshots+1);
  assert.deepEqual(first.revisions,[[a.saved.analysis_id,'a'.repeat(64)]]);
  assert.deepEqual(first.bindings,[[a.saved.analysis_id,'new',a.original]]);
  const denied=await save(stale,'b'.repeat(64));
  assert.equal(denied.ok,false);assert.match(denied.code,/SQLITE_PRIMARY_STALE_REVISION_RELOAD_REQUIRED/);
  const staleAfter=await loaded(stale);assert.deepEqual(staleAfter.revisions,staleBefore.revisions);assert.deepEqual(staleAfter.bindings,staleBefore.bindings);
  assert.equal(staleAfter.guard,'UNVERIFIED_RELOAD_REQUIRED');
  assert.deepEqual(await durable(),first);
  await writer.close();await stale.close();
  console.log('PASS G265_REVISION_BINDING_NATIVE_EXACT_ITEM_ATOMIC_ACK_REPLAY_STALE_ZERO_SNAPSHOT');
  const rollbackPage=await tab();assert.equal(receipts.get(rollbackPage).boot.boot_persist_skipped,true);
  await rollbackPage.bringToFront();
  const recovered=await rollbackPage.evaluate(id=>window.__identity.resolveRevisionAnalysisTarget({analysis_id:id}),a.saved.analysis_id);
  assert.equal(recovered.capture_group_id,a.original);
  const bad=await save(rollbackPage,'c'.repeat(64),{mode:'invalid-existing'});
  assert.equal(bad.ok,false);assert.equal(bad.code,'ANALYSIS_REVISION_TARGET_INSTANCE_MISMATCH');
  const rolled=await durable();assert.equal(rolled.hash,first.hash);assert.deepEqual(rolled.revision,first.revision);
  assert.deepEqual(rolled.revisions,first.revisions);assert.deepEqual(rolled.bindings,first.bindings);
  const rolledLocal=await loaded(rollbackPage);
  assert.equal(rolledLocal.revisions.length,1);assert.equal(rolledLocal.bindings.length,1);assert.equal(rolledLocal.guard,'UNVERIFIED_RELOAD_REQUIRED');
  await rollbackPage.close();
  console.log('PASS G265_REVISION_BINDING_NATIVE_FRESH_READBACK_BINDING_FAILURE_ROLLBACK');
  const missingPage=await tab();assert.equal(receipts.get(missingPage).boot.boot_persist_skipped,true);
  const missing=await save(missingPage,'d'.repeat(64),{mode:'missing',replay:true});
  assert.equal(missing.ok,true);assert.equal(missing.saved.identity_binding_status,'UNBOUND_NO_EXACT_CONTEXT');assert.equal(missing.saved.identity_context,null);
  const unbound=await durable();assert.equal(unbound.revisions.length,2);assert.deepEqual(unbound.bindings,first.bindings);
  await missingPage.close();
  console.log('PASS G265_REVISION_BINDING_NATIVE_MISSING_EXACT_CONTEXT_RAW_UNBOUND');
  const lostPage=await tab();assert.equal(receipts.get(lostPage).boot.boot_persist_skipped,true);
  const lost=await save(lostPage,'e'.repeat(64),{dropAck:true});
  assert.equal(lost.ok,false);assert.equal(lost.nativeComplete,1);
  const committed=await durable();assert.equal(committed.revision.generation,unbound.revision.generation+1);
  assert.equal(committed.snapshots,unbound.snapshots+1);
  const lostId=committed.revisions.find(x=>x[1]==='e'.repeat(64))?.[0];assert.ok(lostId);
  assert.ok(committed.bindings.some(x=>x[0]===lostId&&x[2]===lost.original));
  assert.equal((await loaded(lostPage)).guard,'UNVERIFIED_RELOAD_REQUIRED');
  assert.equal((await save(lostPage,'f'.repeat(64))).ok,false);assert.deepEqual(await durable(),committed);
  await lostPage.close();
  const fresh=await tab();assert.equal(receipts.get(fresh).boot.boot_persist_skipped,true);await fresh.bringToFront();
  const bound=await fresh.evaluate(id=>window.__identity.resolveRevisionAnalysisTarget({analysis_id:id}),lostId);
  assert.equal(bound.capture_group_id,lost.original);assert.deepEqual(await durable(),committed);
  console.log('PASS G265_REVISION_BINDING_NATIVE_POSTCOMMIT_LOST_ACK_STICKY_NO_RETRY_BOTH_ROWS_FRESH');
}finally{await browser.close();}
