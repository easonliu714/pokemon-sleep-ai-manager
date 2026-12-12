// G265: live confirmation Workbench handler, native production SQLite + Web Locks/IndexedDB.
// Disposable localhost only; no player database or opt-in writer.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import initSqlJs from 'sql.js';
const base=new URL(process.env.BASE_URL||'http://127.0.0.1:4173/');
assert.equal(base.hostname,'127.0.0.1');
const SQL=await initSqlJs();
// Same SQL.js build as the production fixture. Prove export/reopen behavior
// before testing the real handler: TEMP is connection-local; main survives.
const triggerName='g265_fail_history';
const triggerSQL="CREATE TRIGGER g265_fail_history BEFORE INSERT ON pokemon_history WHEN NEW.source_update_id IN ('analysis:g265-apply-rollback','evolution-override:g265-apply-override-rollback') BEGIN SELECT RAISE(ABORT,'G265_INJECTED_HISTORY_FAILURE'); END";
{
  const control=new SQL.Database();
  try{
    control.run('CREATE TABLE pokemon_history(source_update_id TEXT)');
    control.run(triggerSQL.replace('CREATE TRIGGER','CREATE TEMP TRIGGER'));
    assert.equal(control.exec("SELECT name FROM sqlite_temp_master WHERE type='trigger' AND name='g265_fail_history'")[0]?.values?.length,1);
    control.export();
    assert.equal(control.exec("SELECT name FROM sqlite_temp_master WHERE type='trigger' AND name='g265_fail_history'").length,0,'G265_TEMP_TRIGGER_EXPORT_NEGATIVE');
    control.run(triggerSQL);
    const bytes=control.export();
    const reopened=new SQL.Database(bytes);
    try{
      for(const image of [control,reopened]){
        assert.equal(image.exec("SELECT name FROM sqlite_master WHERE type='trigger' AND name='g265_fail_history'")[0]?.values?.length,1);
        image.run("INSERT INTO pokemon_history VALUES('unrelated')");
        assert.throws(()=>image.run("INSERT INTO pokemon_history VALUES('analysis:g265-apply-rollback')"),/G265_INJECTED_HISTORY_FAILURE/);
        assert.throws(()=>image.run("INSERT INTO pokemon_history VALUES('evolution-override:g265-apply-override-rollback')"),/G265_INJECTED_HISTORY_FAILURE/);
      }
    }finally{reopened.close();}
    console.log('PASS G265_HISTORY_TRIGGER_SQLJS_EXPORT_TEMP_NEGATIVE_MAIN_POSITIVE');
  }finally{control.close();}
}
const browser=await chromium.launch({channel:'chromium',headless:true,args:['--no-sandbox']});
const context=await browser.newContext({serviceWorkers:'block'});
const endpoint=new URL('g265-confirmation-apply-disposable',base).href;
const receipts=new WeakMap();
try{
  await context.route('**/g265-confirmation-apply-disposable',r=>r.fulfill({status:200,contentType:'text/html',body:'<!doctype html><title>Disposable confirmation apply</title><section id="analysisConfirmationWorkbench"></section>'}));
  async function tab(seed=false){
    const page=await context.newPage();await page.goto(endpoint);
    page.on('console',m=>{if(m.text().startsWith('G265_APPLY_NATIVE_'))console.log(m.text());});
    await page.addScriptTag({url:new URL('node_modules/sql.js/dist/sql-wasm.js',base).href});
    const receipt=await page.evaluate(async seed=>{
      const boot=window.initSqlJs;window.initSqlJs=()=>boot({locateFile:f=>'/node_modules/sql.js/dist/'+f});
      window.__db=await import('/assets/js/database.js');
      const bootReceipt=await window.__db.initializeDatabase();
      await import('/assets/js/analysis-confirmation-workbench.js');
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
  assert.equal(stable,true,'G265_APPLY_NATIVE_SEED_CONVERGENCE');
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
        if(!(v.bytes instanceof ArrayBuffer))throw Error('G265_APPLY_NATIVE_PRIMARY_MISSING');
        const bytes=new Uint8Array(v.bytes),digest=await crypto.subtle.digest('SHA-256',bytes);
        const chunks=[];for(let i=0;i<bytes.length;i+=32768)chunks.push(btoa(String.fromCharCode(...bytes.subarray(i,i+32768))));
        return {hash:Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join(''),revision:v.revision,snapshots:v.snapshots,chunks};
      }finally{db.close();}
    });
    assert.equal(data.hash,data.revision?.sha256);
    const db=new SQL.Database(Uint8Array.from(data.chunks.flatMap(x=>Array.from(Buffer.from(x,'base64')))));
    try{return {hash:data.hash,revision:data.revision,snapshots:data.snapshots,
      pokemon:read(db,'pokemon',"SELECT pokemon_id,nickname,level,source_update_id FROM pokemon WHERE source_update_id LIKE 'analysis:g265-apply-%' ORDER BY pokemon_id"),
      observations:read(db,'pokemon_analysis_observation',"SELECT analysis_id,pokemon_id,applied_at IS NOT NULL FROM pokemon_analysis_observation WHERE analysis_id LIKE 'g265-apply-%' ORDER BY analysis_id"),
      history:read(db,'pokemon_history',"SELECT source_update_id,event_type,pokemon_id FROM pokemon_history WHERE source_update_id LIKE 'analysis:g265-apply-%' ORDER BY source_update_id"),
      overrides:read(db,'pokemon_evolution_override',"SELECT pokemon_id,override_status,required_level FROM pokemon_evolution_override ORDER BY pokemon_id"),
      overrideHistory:read(db,'pokemon_history',"SELECT pokemon_id,event_type,source_update_id FROM pokemon_history WHERE source_update_id LIKE 'evolution-override%g265-apply-%' ORDER BY source_update_id"),
      fixtureTriggers:db.exec("SELECT name FROM sqlite_master WHERE type='trigger' AND name='g265_fail_history'")[0]?.values||[]};}
    finally{db.close();}
  }
  async function loaded(page){
    await page.bringToFront();
    return page.evaluate(async()=>{
      const bytes=window.__db.exportBytes();
      const digest=await crypto.subtle.digest('SHA-256',bytes);
      return {hash:Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join(''),
        guard:window.__guard.getSqliteDirectWriteGuardStatus().status};
    });
  }
  async function apply(page,id,{mode='new',target='',dropAck=false,failHistory=false,evolutionOverride=null}={}){
    await page.bringToFront();
    return page.evaluate(async({id,mode,target,dropAck,failHistory,triggerSQL,triggerName,evolutionOverride})=>{
      const events=[],applied=[];
      const terminal=e=>events.push(e.detail);
      const appliedEvent=e=>applied.push(e.detail);
      window.addEventListener('pokemon-sleep:analysis-confirmation-terminal',terminal);
      window.addEventListener('pokemon-sleep:analysis-confirmed-applied',appliedEvent);
      let nativeComplete=0,triggerBeforeSnapshot=null,triggerAfterSnapshot=null;
      const hasTrigger=()=>window.__db.rows("SELECT name FROM sqlite_master WHERE type='trigger' AND name=?",[triggerName]).length===1;
      const snapshotReceipt=event=>{if(failHistory&&event.detail?.stage==='SQLITE_SNAPSHOT_COMPLETED')triggerAfterSnapshot=hasTrigger();};
      window.addEventListener('pokemon-sleep:startup-progress',snapshotReceipt);
      const nativeTransaction=IDBDatabase.prototype.transaction;
      try{
        // Synthetic review input only. The real Workbench owns render, readDraft,
        // onclick, snapshot, transaction, lease, persist and terminal events.
        window.dispatchEvent(new CustomEvent('pokemon-sleep:analysis-confirmation-group-selected',{detail:{
          group_id:id,revision:{analysis_id:id,revision_no:1,source_image_ref:'synthetic:'+id,analysis_type:'g265-test',provider:'local'},
          draft:{species:'皮卡丘',nickname:id,level:10,ingredients:[],subskills:[],field_evidence:{},source_refs:['synthetic:'+id],conflicts:[],...(evolutionOverride?{evolution_authority_mode:evolutionOverride==='CLEAR'?'PUBLIC_MASTER':'PLAYER_OVERRIDE',evolution_override_status:'CUSTOM_REQUIREMENTS',evolution_level_required:23}:{})}
        }}));
        const root=document.getElementById('analysisConfirmationWorkbench');
        if(evolutionOverride){
          // Wait for the real group-bound UI enhancement scheduled on selection.
          await new Promise(resolve=>setTimeout(resolve,0));
          const modeNode=root.querySelector('#evolutionAuthorityMode');
          if(!modeNode||modeNode.value!==(evolutionOverride==='CLEAR'?'PUBLIC_MASTER':'PLAYER_OVERRIDE'))throw Error('G265_OVERRIDE_INTENT_UI_NOT_READY');
        }
        const button=root.querySelector('#applyConfirmedAnalysis');
        if(typeof button?.onclick!=='function')throw Error('G265_ACTUAL_APPLY_HANDLER_MISSING');
        root.querySelector('input[name="analysisTarget"][value="'+mode+'"]').checked=true;
        root.querySelector('#analysisExistingPokemon').value=target;
        // SQL.js snapshot exports/reopens the image, dropping TEMP objects.
        // Main-schema trigger survives export but is confined to this synthetic
        // loaded image; its WHEN condition targets only the rollback case.
        // Never persist it to primary or install it in production source.
        if(failHistory){
          window.__db.run(triggerSQL);
          triggerBeforeSnapshot=hasTrigger();
          if(!triggerBeforeSnapshot)throw Error('G265_HISTORY_TRIGGER_INSTALL_MISSING');
        }
        if(dropAck)IDBDatabase.prototype.transaction=function(...args){
          const tx=nativeTransaction.apply(this,args),stores=typeof args[0]==='string'?[args[0]]:Array.from(args[0]);
          if(args[1]==='readwrite'&&stores.includes('database')&&!nativeComplete){
            Object.defineProperty(tx,'oncomplete',{configurable:true,get(){return null;},set(callback){
              if(typeof callback!=='function')throw Error('G265_APPLY_NATIVE_ACK_CALLBACK_MISSING');
              tx.addEventListener('complete',()=>{
                nativeComplete++;
                Object.defineProperty(tx,'error',{configurable:true,value:null});
                queueMicrotask(()=>tx.dispatchEvent(new Event('error')));
              },{once:true});
            }});
          }
          return tx;
        };
        await button.onclick();
        return {status:root.querySelector('#analysisConfirmationStatus').textContent,events,applied,nativeComplete,triggerBeforeSnapshot,triggerAfterSnapshot,
          guard:window.__guard.getSqliteDirectWriteGuardStatus().status,
          observationCount:window.__db.rows('SELECT COUNT(*) AS n FROM pokemon_analysis_observation WHERE analysis_id=?',[id])[0].n,
          pokemonCount:window.__db.rows('SELECT COUNT(*) AS n FROM pokemon WHERE source_update_id=?',['analysis:'+id])[0].n,
          overrideCount:window.__db.rows("SELECT name FROM sqlite_master WHERE type='table' AND name='pokemon_evolution_override'").length
            ?window.__db.rows('SELECT COUNT(*) AS n FROM pokemon_evolution_override WHERE source_analysis_id=?',[id])[0].n:0,
          overrideHistoryCount:window.__db.rows('SELECT COUNT(*) AS n FROM pokemon_history WHERE source_update_id=?',['evolution-override:'+id])[0].n};
      }finally{
        IDBDatabase.prototype.transaction=nativeTransaction;
        window.removeEventListener('pokemon-sleep:startup-progress',snapshotReceipt);
        window.removeEventListener('pokemon-sleep:analysis-confirmation-terminal',terminal);
        window.removeEventListener('pokemon-sleep:analysis-confirmed-applied',appliedEvent);
      }
    },{id,mode,target,dropAck,failHistory,triggerSQL,triggerName,evolutionOverride});
  }
  const initial=await durable(),staleBefore=await loaded(stale);
  const firstId='g265-apply-new';
  const first=await apply(writer,firstId);
  assert.equal(first.events.length,1,JSON.stringify(first));
  assert.equal(first.events[0].reason,'applied');
  assert.equal(first.events[0].group_id,firstId);
  assert.equal(first.applied.length,1);
  assert.equal(first.guard,'READY');
  const target=first.events[0].pokemon_id;assert.ok(target);
  const after=await durable();
  assert.equal(after.revision.generation,initial.revision.generation+1);
  assert.equal(after.snapshots,initial.snapshots+1);
  assert.deepEqual(after.pokemon,[[target,firstId,10,'analysis:'+firstId]]);
  assert.deepEqual(after.observations,[[firstId,target,1]]);
  assert.deepEqual(after.history,[['analysis:'+firstId,'analysis_confirmed_create',target]]);
  const denied=await apply(stale,'g265-apply-stale');
  assert.match(denied.status,/SQLITE_PRIMARY_STALE_REVISION_RELOAD_REQUIRED/);
  assert.deepEqual(denied.events,[]);assert.deepEqual(denied.applied,[]);
  assert.equal(denied.observationCount,0);assert.equal(denied.pokemonCount,0);
  assert.equal((await loaded(stale)).hash,staleBefore.hash);
  assert.deepEqual(await durable(),after);
  await writer.close();await stale.close();
  console.log('PASS G265_ACTUAL_CONFIRMATION_NEW_ACK_STALE_ZERO_SQL_SNAPSHOT');

  const fresh=await tab();assert.equal(receipts.get(fresh).boot.boot_persist_skipped,true);
  const existingId='g265-apply-existing';
  const updated=await apply(fresh,existingId,{mode:'existing',target});
  assert.equal(updated.events[0]?.reason,'applied',JSON.stringify(updated));
  assert.equal(updated.events[0]?.pokemon_id,target);
  const updatedState=await durable();
  assert.equal(updatedState.revision.generation,after.revision.generation+1);
  assert.equal(updatedState.snapshots,after.snapshots+1);
  assert.deepEqual(updatedState.pokemon,[[target,existingId,10,'analysis:'+existingId]]);
  assert.equal(updatedState.history.length,2);
  assert.ok(updatedState.history.some(x=>x[0]==='analysis:'+existingId&&x[1]==='analysis_sparse_patch_update'&&x[2]===target));
  const holdId='g265-apply-hold';
  const held=await apply(fresh,holdId,{mode:'hold'});
  assert.equal(held.events[0]?.reason,'held',JSON.stringify(held));
  assert.equal(held.applied.length,0);
  const holdState=await durable();
  assert.equal(holdState.revision.generation,updatedState.revision.generation+1);
  assert.equal(holdState.snapshots,updatedState.snapshots+1);
  assert.deepEqual(holdState.pokemon,updatedState.pokemon);
  assert.deepEqual(holdState.history,updatedState.history);
  assert.ok(holdState.observations.some(x=>x[0]===holdId&&x[1]===null&&x[2]===0));
  await fresh.close();
  console.log('PASS G265_ACTUAL_CONFIRMATION_EXISTING_AND_OBSERVATION_ONLY_HOLD');

  const rollback=await tab();assert.equal(receipts.get(rollback).boot.boot_persist_skipped,true);
  const rolled=await apply(rollback,'g265-apply-rollback',{failHistory:true});
  assert.equal(rolled.triggerBeforeSnapshot,true,'G265_HISTORY_TRIGGER_BEFORE_SNAPSHOT');
  assert.equal(rolled.triggerAfterSnapshot,true,'G265_HISTORY_TRIGGER_AFTER_SNAPSHOT');
  assert.match(rolled.status,/G265_INJECTED_HISTORY_FAILURE/);
  assert.equal(rolled.pokemonCount,0);assert.equal(rolled.observationCount,0);
  assert.deepEqual(rolled.events,[]);assert.deepEqual(rolled.applied,[]);
  const rollbackState=await durable();
  assert.equal(rollbackState.hash,holdState.hash);
  assert.deepEqual(rollbackState.revision,holdState.revision);
  assert.deepEqual(rollbackState.pokemon,holdState.pokemon);
  assert.deepEqual(rollbackState.observations,holdState.observations);
  assert.deepEqual(rollbackState.history,holdState.history);
  assert.equal(rollbackState.snapshots,holdState.snapshots+1,'G265_ROLLBACK_ONE_PREWRITE_SNAPSHOT');
  assert.deepEqual(rollbackState.fixtureTriggers,[],'G265_ROLLBACK_TRIGGER_NEVER_PRIMARY_DURABLE');
  await rollback.close();
  console.log('PASS G265_ACTUAL_CONFIRMATION_HISTORY_FAILURE_ROLLBACK');

  const lostPage=await tab();assert.equal(receipts.get(lostPage).boot.boot_persist_skipped,true);
  const lostId='g265-apply-lost-ack';
  const lost=await apply(lostPage,lostId,{dropAck:true});
  assert.equal(lost.nativeComplete,1,JSON.stringify(lost));
  assert.match(lost.status,/寫入結果未確認/);
  assert.equal(lost.guard,'UNVERIFIED_RELOAD_REQUIRED');
  assert.deepEqual(lost.events,[]);assert.deepEqual(lost.applied,[]);
  const committed=await durable();
  assert.equal(committed.revision.generation,rollbackState.revision.generation+1);
  assert.equal(committed.snapshots,rollbackState.snapshots+1);
  const lostTarget=committed.pokemon.find(x=>x[3]==='analysis:'+lostId)?.[0];assert.ok(lostTarget);
  assert.ok(committed.observations.some(x=>x[0]===lostId&&x[1]===lostTarget&&x[2]===1));
  assert.ok(committed.history.some(x=>x[0]==='analysis:'+lostId&&x[2]===lostTarget));
  const retry=await apply(lostPage,lostId);
  assert.deepEqual(retry.events,[]);assert.deepEqual(retry.applied,[]);
  assert.deepEqual(await durable(),committed);
  await lostPage.close();
  const reader=await tab();assert.equal(receipts.get(reader).boot.boot_persist_skipped,true);
  await reader.bringToFront();
  const reread=await reader.evaluate(id=>window.__db.rows('SELECT pokemon_id FROM pokemon_analysis_observation WHERE analysis_id=?',[id]),lostId);
  assert.deepEqual(reread,[{pokemon_id:lostTarget}]);
  assert.deepEqual(await durable(),committed);
  console.log('PASS G265_ACTUAL_CONFIRMATION_NATIVE_LOST_ACK_STICKY_FRESH_RELOAD');
  // Actual explicit override and clear must share one generation/snapshot each.
  const overrideId='g265-apply-override';
  const override=await apply(reader,overrideId,{evolutionOverride:'CUSTOM'});
  assert.equal(override.events[0]?.reason,'applied',JSON.stringify(override));
  assert.equal(override.guard,'READY');
  const overrideTarget=override.events[0].pokemon_id;
  const overridden=await durable();
  assert.equal(overridden.revision.generation,committed.revision.generation+1);
  assert.equal(overridden.snapshots,committed.snapshots+1);
  assert.deepEqual(overridden.overrides,[[overrideTarget,'CUSTOM_REQUIREMENTS',23]]);
  assert.deepEqual(overridden.overrideHistory,[[overrideTarget,'player_evolution_override_applied','evolution-override:'+overrideId]]);
  const clearId='g265-apply-override-clear';
  const cleared=await apply(reader,clearId,{mode:'existing',target:overrideTarget,evolutionOverride:'CLEAR'});
  assert.equal(cleared.events[0]?.reason,'applied',JSON.stringify(cleared));
  const clearedState=await durable();
  assert.equal(clearedState.revision.generation,overridden.revision.generation+1);
  assert.equal(clearedState.snapshots,overridden.snapshots+1);
  assert.deepEqual(clearedState.overrides,[]);
  assert.ok(clearedState.overrideHistory.some(x=>x[0]===overrideTarget&&x[1]==='player_evolution_override_cleared'&&x[2]==='evolution-override-clear:'+clearId));
  console.log('PASS G265_ACTUAL_CONFIRMATION_EVOLUTION_OVERRIDE_ONE_ACK_AND_CLEAR');
  await reader.close();

  // Inject failure after real override upsert, at the History insert.
  // All loaded and durable rows must roll back together; fixture-only trigger.
  const overrideRollbackPage=await tab();
  assert.equal(receipts.get(overrideRollbackPage).boot.boot_persist_skipped,true);
  const overrideRollbackId='g265-apply-override-rollback';
  const overrideRolled=await apply(overrideRollbackPage,overrideRollbackId,{evolutionOverride:'CUSTOM',failHistory:true});
  assert.equal(overrideRolled.triggerBeforeSnapshot,true);
  assert.equal(overrideRolled.triggerAfterSnapshot,true);
  assert.match(overrideRolled.status,/G265_INJECTED_HISTORY_FAILURE/);
  assert.equal(overrideRolled.pokemonCount,0);assert.equal(overrideRolled.observationCount,0);
  assert.equal(overrideRolled.overrideCount,0);assert.equal(overrideRolled.overrideHistoryCount,0);
  assert.equal(overrideRolled.guard,'READY');
  assert.deepEqual(overrideRolled.events,[]);assert.deepEqual(overrideRolled.applied,[]);
  const overrideRollbackState=await durable();
  assert.deepEqual(overrideRollbackState,{...clearedState,snapshots:clearedState.snapshots+1});
  await overrideRollbackPage.close();
  console.log('PASS G265_ACTUAL_CONFIRMATION_EVOLUTION_HISTORY_FAILURE_ATOMIC_ROLLBACK');

  // Native IDB commits but the app loses ACK: one durable generation,
  // sticky guard forbids replay and fresh reload observes exact override.
  const overrideLostPage=await tab();
  assert.equal(receipts.get(overrideLostPage).boot.boot_persist_skipped,true);
  const overrideLostId='g265-apply-override-lost-ack';
  const overrideLost=await apply(overrideLostPage,overrideLostId,{evolutionOverride:'CUSTOM',dropAck:true});
  assert.equal(overrideLost.nativeComplete,1,JSON.stringify(overrideLost));
  assert.match(overrideLost.status,/寫入結果未確認/);
  assert.equal(overrideLost.guard,'UNVERIFIED_RELOAD_REQUIRED');
  assert.deepEqual(overrideLost.events,[]);assert.deepEqual(overrideLost.applied,[]);
  const overrideLostState=await durable();
  assert.equal(overrideLostState.revision.generation,overrideRollbackState.revision.generation+1);
  assert.equal(overrideLostState.snapshots,overrideRollbackState.snapshots+1);
  const overrideLostTarget=overrideLostState.pokemon.find(x=>x[3]==='analysis:'+overrideLostId)?.[0];
  assert.ok(overrideLostTarget);
  assert.deepEqual(overrideLostState.overrides,[[overrideLostTarget,'CUSTOM_REQUIREMENTS',23]]);
  assert.deepEqual(overrideLostState.overrideHistory.filter(x=>x[2]==='evolution-override:'+overrideLostId),[[overrideLostTarget,'player_evolution_override_applied','evolution-override:'+overrideLostId]]);
  assert.ok(overrideLostState.observations.some(x=>x[0]===overrideLostId&&x[1]===overrideLostTarget&&x[2]===1));
  assert.ok(overrideLostState.history.some(x=>x[0]==='analysis:'+overrideLostId&&x[2]===overrideLostTarget));
  const overrideRetry=await apply(overrideLostPage,overrideLostId,{evolutionOverride:'CUSTOM'});
  assert.equal(overrideRetry.guard,'UNVERIFIED_RELOAD_REQUIRED');
  assert.deepEqual(overrideRetry.events,[]);assert.deepEqual(overrideRetry.applied,[]);
  assert.deepEqual(await durable(),overrideLostState);
  await overrideLostPage.close();
  const overrideReader=await tab();
  assert.equal(receipts.get(overrideReader).boot.boot_persist_skipped,true);
  await overrideReader.bringToFront();
  const overrideReload=await overrideReader.evaluate(id=>window.__db.rows('SELECT pokemon_id,required_level FROM pokemon_evolution_override WHERE source_analysis_id=?',[id]),overrideLostId);
  assert.deepEqual(overrideReload,[{pokemon_id:overrideLostTarget,required_level:23}]);
  assert.deepEqual(await durable(),overrideLostState);
  console.log('PASS G265_ACTUAL_CONFIRMATION_EVOLUTION_ACK_LOSS_STICKY_FRESH_RELOAD');
}finally{await browser.close();}
