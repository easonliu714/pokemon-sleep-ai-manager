// Negative-first contract: execute the complete production modules with the real guard.
// Synthetic SQL and lease only; native durability is a separate acceptance gate.
import assert from 'node:assert/strict';
import {mkdtemp,copyFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
const dir=await mkdtemp(join(tmpdir(),'g265-binding-'));
try {
  await writeFile(join(dir,'package.json'),'{"type":"module"}');
  for(const name of ['analysis-revision-store','analysis-target-identity','sqlite-direct-write-window-guard','revision-bound-target-context-v042734'])
    await copyFile(fileURLToPath(new URL('../assets/js/'+name+'.js',import.meta.url)),join(dir,name+'.js'));
  await writeFile(join(dir,'time-utils.js'),'export const localIso=()=>new Date().toISOString();');
  await writeFile(join(dir,'storage.js'),`
    export async function withPrimarySqliteMutationLock(fn){
      if(globalThis.lease)throw Error('nested lease');
      const lease={};globalThis.lease=lease;
      try{return await fn(lease)}finally{globalThis.lease=null}
    }`);
  await writeFile(join(dir,'database.js'),`
    import {assertSqliteDirectWriteAllowed as guard} from './sqlite-direct-write-window-guard.js';
    export const state={writes:[],acks:[],snapshots:0,tx:false};
    export function run(sql,args=[]){guard();if(/^INSERT/i.test(sql.trim()))state.writes.push({sql,args:[...args],tx:state.tx});}
    export function rows(){return []}
    export function begin(){guard();state.tx=true}
    export function commit(){guard();state.tx=false}
    export function rollback(){guard();state.tx=false}
    export async function snapshot(){state.snapshots++}
    export async function persist(options){guard();assertLease(options);state.acks.push(structuredClone(state.writes))}
    function assertLease(options){if(!globalThis.lease||options?.primaryMutationLease!==globalThis.lease)throw Error('unleased persist')}
  `);
  const listeners=new Map(),errors=[];
  globalThis.addEventListener=(name,fn)=>{const a=listeners.get(name)||[];a.push(fn);listeners.set(name,a)};
  globalThis.CustomEvent=class{constructor(type,{detail}){this.type=type;this.detail=detail}};
  globalThis.dispatchEvent=event=>{for(const fn of listeners.get(event.type)||[]){try{fn(event)}catch(e){errors.push(e.code||e.message)}}return true};
  const load=name=>import(pathToFileURL(join(dir,name+'.js')).href);
  const identity=await load('analysis-target-identity');
  await load('revision-bound-target-context-v042734');
  const revision=await load('analysis-revision-store');
  const {state}=await load('database');
  const guard=await load('sqlite-direct-write-window-guard');
  const original=identity.createNewPokemonAnalysisContext();
  identity.setActiveAnalysisTargetContext(original);
  globalThis.PokemonSleepPerImageRuntimeContextV042733={getState:()=>({selected_count:2}),contextForItem:id=>id==='a'.repeat(64)?structuredClone(original):null};
  // The mutable target is already different even before save; exact image wins.
  identity.setActiveAnalysisTargetContext(identity.createNewPokemonAnalysisContext());
  const pending=revision.saveAnalysisRevision({imageSha256:'a'.repeat(64),analysisType:'test',result:{synthetic:true}});
  identity.setActiveAnalysisTargetContext(identity.createNewPokemonAnalysisContext());
  // Change batch authority while admission is pending; event cannot rebind.
  globalThis.PokemonSleepPerImageRuntimeContextV042733.contextForItem=()=>identity.createNewPokemonAnalysisContext();
  const saved=await pending;
  const beforeReplay=state.writes.length;
  globalThis.dispatchEvent(new CustomEvent('pokemon-sleep:analysis-revision-saved',{detail:saved}));
  const ack=state.acks[0]||[];
  const binding=ack.filter(w=>/INSERT\s+(?:OR REPLACE\s+)?INTO\s+image_analysis_target_binding/i.test(w.sql));
  const rev=ack.filter(w=>/INSERT\s+INTO\s+image_analysis_revision/i.test(w.sql));
  console.log(JSON.stringify({acks:state.acks.length,revisionWrites:rev.length,bindingWrites:binding.length,errors,guard:guard.getSqliteDirectWriteGuardStatus().status}));
  assert.equal(state.acks.length,1,'one durable ACK only');
  assert.equal(rev.length,1,'revision in ACK');
  assert.equal(binding.length,1,'binding must be in the SAME durable ACK');
  assert.ok(rev[0].tx&&binding[0].tx,'both inserts inside transaction');
  assert.equal(binding[0].args[0],saved.analysis_id);
  assert.equal(binding[0].args[4],original.capture_group_id,'intent frozen before await');
  assert.equal(saved.identity_context?.capture_group_id,original.capture_group_id);
  assert.doesNotMatch(binding[0].sql,/OR REPLACE/i);
  assert.equal(state.writes.length,beforeReplay,'event replay must not write');
  assert.deepEqual(errors,[]);
  assert.equal(state.snapshots,1);
  assert.equal(guard.getSqliteDirectWriteGuardStatus().status,'READY');
  console.log('PASS_G265_ATOMIC_REVISION_BINDING_CONTRACT');
} finally {await rm(dir,{recursive:true,force:true});}
