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
  for(const name of ['analysis-revision-store','analysis-target-identity','sqlite-direct-write-window-guard','revision-bound-target-context-v042734','data-consistency-multicapture','group-bound-review-session-cache-v042743','group-bound-review-session-event-guard-v042743'])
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
  await writeFile(join(dir,'analysis-confirmation-evolution-authority.js'),`export const resolveEvolutionAuthority=()=>null;export const hydrateEvolutionDraft=draft=>draft;export const evolutionAuthorityLabel=()=>'';`);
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
  const inputPayload={synthetic:true,nested:{value:'original'}};
  const pending=revision.saveAnalysisRevision({imageSha256:'a'.repeat(64),analysisType:'test',result:inputPayload});
  inputPayload.nested.value='after_intake';
  identity.setActiveAnalysisTargetContext(identity.createNewPokemonAnalysisContext());
  // Change batch authority while admission is pending; event cannot rebind.
  globalThis.PokemonSleepPerImageRuntimeContextV042733.contextForItem=()=>identity.createNewPokemonAnalysisContext();
  const saved=await pending;
  assert.equal(saved.result.nested.value,'original','returned evidence must be frozen at intake');
  assert.deepEqual(saved.result,JSON.parse(saved.result_json),'returned evidence must match durable JSON');
  const beforeReplay=state.writes.length;
  globalThis.dispatchEvent(new CustomEvent('pokemon-sleep:analysis-revision-saved',{detail:saved}));
  const ack=state.acks[0]||[];
  const binding=ack.filter(w=>/INSERT\s+(?:OR REPLACE\s+)?INTO\s+image_analysis_target_binding/i.test(w.sql));
  const rev=ack.filter(w=>/INSERT\s+INTO\s+image_analysis_revision/i.test(w.sql));
  console.log(JSON.stringify({acks:state.acks.length,revisionWrites:rev.length,bindingWrites:binding.length,errors,guard:guard.getSqliteDirectWriteGuardStatus().status}));
  assert.equal(state.acks.length,1,'one durable ACK only');
  assert.equal(rev.length,1,'revision in ACK');
  assert.equal(JSON.parse(rev[0].args[10]).nested.value,'original','persisted JSON must match intake, not later caller mutation');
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
  // Actual revision event and production group module, synthetic SQL/DOM dependencies.
  globalThis.document={querySelector:()=>null};
  const multi=await load('data-consistency-multicapture');
  const api=globalThis.PokemonSleepMultiCaptureConsistency;
  globalThis.PokemonSleepPerImageRuntimeContextV042733.contextForItem=()=>null;
  const rawA={pokemon_name:'Pikachu',level:10},rawB={pokemon_name:'Pikachu',level:20};
  const a=await revision.saveAnalysisRevision({imageSha256:'b'.repeat(64),sourceImageRef:'synthetic-A',analysisType:'ai',result:rawA});
  const b=await revision.saveAnalysisRevision({imageSha256:'c'.repeat(64),sourceImageRef:'synthetic-B',analysisType:'ai',result:rawB});
  assert.equal(a.identity_binding_status,'UNBOUND_NO_EXACT_CONTEXT');
  assert.equal(b.identity_binding_status,'UNBOUND_NO_EXACT_CONTEXT');
  const groupFor=id=>api.getState().groups.find(g=>g.draft.analysis_ids.includes(id));
  const ga=groupFor(a.analysis_id),gb=groupFor(b.analysis_id);
  assert.ok(ga&&gb);
  assert.notEqual(ga.id,gb.id,'missing exact distinct sources must not group by species');
  assert.equal(ga.identity_key,null);assert.equal(gb.identity_key,null);
  assert.equal(ga.identity_context,null);assert.equal(gb.identity_context,null);
  assert.equal(ga.draft.level,10);assert.equal(gb.draft.level,20);
  assert.deepEqual(ga.draft.source_refs,['synthetic-A']);assert.deepEqual(gb.draft.source_refs,['synthetic-B']);
  assert.equal(api.getState().active_group_id,ga.id);
  assert.equal(multi.normalizeRevision({...a,identity_context:original}).analysis_target_context,null);
  const emit=receipt=>globalThis.dispatchEvent(new CustomEvent('pokemon-sleep:analysis-revision-saved',{detail:receipt}));
  const beforeReplayGroups=api.getState().groups.length;
  emit(a);
  assert.equal(api.getState().groups.length,beforeReplayGroups);
  assert.equal(groupFor(a.analysis_id).revisions.length,1);
  // Historical receipts are only valid outside an active per-image batch.
  // The real capture listener intentionally clears unstamped receipts during a batch.
  globalThis.PokemonSleepPerImageRuntimeContextV042733.getState=()=>({selected_count:0});
  const make=(id,context=null)=>({analysis_id:id,source_image_ref:id,analysis_type:'ai',result:{pokemon_name:'Pikachu',level:10},identity_context:context});
  emit(make('legacy-A'));emit(make('legacy-B'));
  assert.equal(groupFor('legacy-A').id,groupFor('legacy-B').id);
  assert.notEqual(groupFor('legacy-A').id,ga.id);assert.notEqual(groupFor('legacy-A').id,gb.id);
  const existing={mode:'existing',target_pokemon_id:'synthetic-existing',target_pokemon_instance_id:'synthetic-instance',target_species_snapshot:'Pikachu'};
  const blocked=make('unstamped-existing-in-batch',existing);
  globalThis.PokemonSleepPerImageRuntimeContextV042733.getState=()=>({selected_count:2});
  emit(blocked);
  assert.equal(blocked.identity_context,null,'unstamped batch receipt must fail closed');
  assert.equal(groupFor(blocked.analysis_id).identity_key,null);
  const bound=(id,context)=>({...make(id,context),identity_binding_status:'BOUND_ATOMIC'});
  emit(bound('existing-A',existing));emit(bound('existing-B',existing));
  assert.equal(groupFor('existing-A').id,groupFor('existing-B').id);
  assert.equal(groupFor('existing-A').identity_key,'existing:synthetic-instance');
  assert.notEqual(groupFor('existing-A').id,groupFor(blocked.analysis_id).id);
  emit(bound('new-A',original));emit(bound('new-B',original));
  assert.equal(groupFor('new-A').id,groupFor('new-B').id);
  assert.equal(groupFor('new-A').identity_key,'new:'+original.capture_group_id);
  assert.deepEqual(a.result,rawA);assert.deepEqual(b.result,rawB);
  assert.deepEqual(errors,[]);
  console.log('PASS_G265_MULTICAPTURE_MISSING_EXACT_ISOLATION_EVENT_REPLAY_LEGACY_EXISTING');
  // Execute the real Cache consumer with isolated event delivery; the core
  // snapshot below is controlled to exercise missing, contradictory and exact
  // membership. No real player data, DOM or SQLite writes are involved.
  const savedDocument=globalThis.document;
  delete globalThis.document;
  const cache=await load('group-bound-review-session-cache-v042743');
  globalThis.document=savedDocument;
  const callbacks=new Map(),writes=[];
  let coreState={active_group_id:null,groups:[]};
  const scope={
    PokemonSleepMultiCaptureConsistency:{getState:()=>structuredClone(coreState),normalizeRevision:multi.normalizeRevision},
    addEventListener:(name,fn)=>callbacks.set(name,fn),
  };
  assert.equal(cache.installGroupBoundReviewSessionCache(scope,{coreWriter:draft=>writes.push(draft)}),true);
  const session=scope.PokemonSleepGroupBoundReviewSessionV042743;
  const deliver=receipt=>callbacks.get('pokemon-sleep:analysis-revision-saved')({detail:receipt});
  const missing={...make('cache-missing',existing),identity_binding_status:'UNBOUND_NO_EXACT_CONTEXT',result:{pokemon_name:'Pikachu',level:99}};
  const boundGroup={id:'cache-bound',status:'pending',identity_key:'existing:synthetic-instance',identity_context:existing,revisions:[]};
  coreState.groups=[boundGroup];
  deliver(missing);
  assert.equal(session.getSession('cache-bound'),null,'missing exact must never use residual identity fallback');
  coreState.groups=[{...boundGroup,revisions:[missing]}];
  deliver(missing);
  assert.equal(session.getSession('cache-bound'),null,'exact id in a bound group is not isolated authority');
  const isolated={id:'cache-isolated',status:'pending',unbound_exact:true,identity_key:null,identity_context:null,revisions:[missing]};
  coreState.groups=[boundGroup,{...isolated,status:'closed'}];
  deliver(missing);
  assert.equal(session.getSession(isolated.id),null,'closed isolated group must not reopen');
  coreState.groups=[boundGroup,isolated,{...isolated,id:'cache-ambiguous'}];
  deliver(missing);
  assert.equal(session.getSession(isolated.id),null,'ambiguous exact membership must fail closed');
  coreState.groups=[boundGroup,isolated];
  deliver(missing);deliver(missing);
  assert.deepEqual(session.getSession(isolated.id).seen_analysis_ids,['cache-missing']);
  assert.equal(session.getSession(isolated.id).draft.level,99);
  assert.equal(session.getSession(isolated.id).draft.analysis_target_context,null);
  assert.equal(session.getSession('cache-bound'),null);
  const legacyReceipt=make('cache-legacy'),existingReceipt=bound('cache-existing',existing),newReceipt=bound('cache-new',original);
  coreState.groups=[boundGroup,isolated,{id:'cache-legacy-group',revisions:[legacyReceipt]},{id:'cache-new-group',identity_key:'new:'+original.capture_group_id}];
  deliver(legacyReceipt);deliver(existingReceipt);deliver(newReceipt);
  assert.deepEqual(session.getSession('cache-legacy-group').seen_analysis_ids,['cache-legacy']);
  assert.deepEqual(session.getSession('cache-bound').seen_analysis_ids,['cache-existing']);
  assert.deepEqual(session.getSession('cache-new-group').seen_analysis_ids,['cache-new']);
  assert.equal(writes.length,0,'background consumer must never write active draft');
  assert.deepEqual(errors,[]);
  console.log('PASS_G265_CACHE_MISSING_EXACT_NO_FALLBACK_UNIQUE_ISOLATED_REPLAY_COMPATIBILITY');
  // Negative-first: actual capture and bubble consumers must not bypass
  // the isolated receipt contract. Synthetic event dispatch, no native E2E.
  delete globalThis.document;
  const eventGuard=await load('group-bound-review-session-event-guard-v042743');
  globalThis.document=savedDocument;
  for(const eventName of ['pokemon-sleep:analysis-confirmation-group-selected','pokemon-sleep:analysis-confirmation-merged']){
    const eventListeners=new Map();
    const receipt={...missing,analysis_id:'event-probe-missing',source_image_ref:'event-probe',result:{pokemon_name:'Pikachu',level:99}};
    const expectedGroup={id:'event-isolated',status:'pending',unbound_exact:true,identity_key:null,identity_context:null,revisions:[receipt]};
    const wrongGroup={...boundGroup,id:'event-bound',revisions:[]};
    let eventGroups=[wrongGroup,expectedGroup];
    const eventScope={
      PokemonSleepMultiCaptureConsistency:{
        getState:()=>({active_group_id:null,groups:eventGroups}),
        normalizeRevision:multi.normalizeRevision,
      },
      addEventListener:(name,fn,capture=false)=>{
        const entries=eventListeners.get(name)||[];
        entries.push({fn,capture:Boolean(capture)});
        eventListeners.set(name,entries);
      },
    };
    assert.equal(eventGuard.installGroupBoundReviewEventGuard(eventScope),true);
    const eventSession=eventScope.PokemonSleepGroupBoundReviewSessionV042743;
    const send=(detail,{bubbleOnly=false}={})=>{
      let stopped=false;
      const event={detail,stopImmediatePropagation:()=>{stopped=true}};
      for(const h of [...(eventListeners.get(eventName)||[])].filter(h=>!bubbleOnly||!h.capture).sort((a,b)=>Number(b.capture)-Number(a.capture))){
        if(stopped)break;
        h.fn(event);
      }
      return stopped;
    };
    const wrongEvent=(reason='negative_probe')=>({group_id:wrongGroup.id,reason,revision:receipt,draft:{analysis_ids:[],source_refs:[],analysis_target_context:existing},identity_context:existing});
    const blocked=send(wrongEvent());
    const bad=eventSession.getSession(wrongGroup.id);
    assert.equal(Boolean(bad?.seen_analysis_ids?.includes(receipt.analysis_id)),false,eventName+' must not ingest missing exact into a bound group');
    assert.notEqual(bad?.draft?.level,99,eventName+' must not project foreign level');
    assert.equal(blocked,true,eventName+' invalid receipt must not reach later renderers');
    for(const reason of ['explicit_manual_save_v042738','explicit_manual_save_authority_promotion_v042742']){
      assert.equal(send(wrongEvent(reason)),true,eventName+' malformed manual promotion must fail closed');
      assert.equal(send(wrongEvent(reason),{bubbleOnly:true}),true,eventName+' cache-only manual promotion must fail closed');
    }
    assert.equal(send(wrongEvent(),{bubbleOnly:true}),true,eventName+' cache-only receipt must fail closed');
    assert.equal(eventSession.getSession(wrongGroup.id),null);
    const isolatedReceipt={...receipt,identity_context:null};
    const positive=()=>({group_id:expectedGroup.id,reason:'positive_probe',revision:isolatedReceipt,draft:{analysis_ids:[],source_refs:[],analysis_target_context:null},identity_context:null});
    assert.equal(send({...positive(),identity_context:existing}),true,eventName+' residual event context must not be projected');
    assert.equal(send({...positive(),draft:{analysis_target_context:existing}}),true,eventName+' residual draft target must not be projected');
    eventGroups=[wrongGroup,{...expectedGroup,status:'closed'}];
    assert.equal(send(positive()),true,eventName+' closed isolated group must not reopen');
    eventGroups=[wrongGroup,expectedGroup,{...expectedGroup,id:'event-ambiguous'}];
    assert.equal(send(positive()),true,eventName+' ambiguous membership must fail closed');
    assert.equal(eventSession.getSession(expectedGroup.id),null);
    eventGroups=[wrongGroup,expectedGroup];
    assert.equal(send(positive()),false);assert.equal(send(positive()),false);
    const good=eventSession.getSession(expectedGroup.id);
    assert.deepEqual(good?.seen_analysis_ids,[receipt.analysis_id],eventName+' positive and replay');
    assert.equal(good?.draft?.level,99);
    assert.equal(good?.draft?.analysis_target_context,null);
    // Existing bound and legacy receipts remain compatible; no global event ban.
    const normal=bound('event-normal-bound',existing);
    const legacy=make('event-normal-legacy');
    eventGroups=[...eventGroups,{...wrongGroup,revisions:[normal]},{id:'event-legacy',status:'pending',identity_context:null,identity_key:null,revisions:[legacy]}].filter((row,i,arr)=>arr.findLastIndex(other=>other.id===row.id)===i);
    assert.equal(send({group_id:wrongGroup.id,reason:'normal_bound',revision:normal,draft:{},identity_context:existing}),false);
    assert.equal(send({group_id:'event-legacy',reason:'normal_legacy',revision:legacy,draft:{},identity_context:null}),false);
    assert.deepEqual(eventSession.getSession(wrongGroup.id)?.seen_analysis_ids,[normal.analysis_id]);
    assert.deepEqual(eventSession.getSession('event-legacy')?.seen_analysis_ids,[legacy.analysis_id]);
  }
  console.log('PASS_G265_EVENT_GUARD_MISSING_EXACT_SELECTED_MERGED_ISOLATION');

  // Execute the actual Apply function body with a controlled snapshot/ACK.
  // Synthetic dependencies only: verifies receipt routing, not native durability.
  const {readFile}=await import('node:fs/promises');
  const applySource=await readFile(new URL('../assets/js/analysis-confirmation-workbench.js',import.meta.url),'utf8');
  const coreSource=await readFile(new URL('../assets/js/data-consistency-multicapture.js',import.meta.url),'utf8');
  const applyBody=applySource.slice(applySource.indexOf('let applyInFlight=false;'),applySource.indexOf('\nfunction activateGroup('));
  // Execute actual Evolution helpers, not a no-op mock that could hide a second writer.
  const evolutionSource=await readFile(new URL('../assets/js/analysis-confirmation-evolution-authority.js',import.meta.url),'utf8');
  const exactEvolution=(a,b)=>{const i=evolutionSource.indexOf(a),j=evolutionSource.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,'missing evolution helper '+a);return evolutionSource.slice(i,j).replace(/^export /gm,'')};
  const evolutionBody=exactEvolution('const text=','const clone=')+exactEvolution('function requirementFieldsFrom(','export function getPersistedPlayerEvolutionOverride(')+exactEvolution('export function captureAppliedEvolutionOverride(','\nfunction installPlayerEvolutionOverrideUi(');
  const probeApply=new Function('phase','mode',[
    "let currentRevision={analysis_id:'A',source_image_ref:'image-A',revision_no:1},currentGroupId='group-A';",
    "const calls=[],admission=[],status={},rows=()=>{admission.push('READ');return []},root={querySelector:s=>s==='#analysisConfirmationStatus'?status:s.includes('checked')?{value:mode}:{value:''}};",
    "const ensureRoot=()=>root,readDraft=()=>({species:'Pikachu',ingredients:[],subskills:[]}),makeId=()=> 'new-id',patchValue=(v,b)=>v??b??null;",
    "let activeLease=null,window=false,privileged=false,uncertain=false,hold=phase==='reconciliation';const lease={};const beginSqliteExclusiveWriteWindow=()=>{window=true;admission.push('WINDOW');return ({uncertainOutcome})=>{window=false;uncertain=uncertainOutcome;admission.push('CLOSE')}};",
    "const withPrimarySqliteMutationLock=async fn=>{admission.push('LEASE');if(phase==='deny')throw Error('DENIED');activeLease=lease;try{if(phase==='lock_drift')switchGroup();return await fn(lease)}finally{activeLease=null}},withSqliteCoordinatedMutation=fn=>{privileged=true;try{return fn()}finally{privileged=false}};",
    "const requireSQL=()=>{if(!activeLease||!window||!privileged)throw Error('SQL_WITHOUT_ADMISSION')};",
    "const run=(sql,args)=>{requireSQL();calls.push({sql,args});if(sql==='ROLLBACK'&&phase==='rollback_fail')throw Error('ROLLBACK_FAILED');if(phase==='override_history_fail'&&args?.[2]==='player_evolution_override_applied')throw Error('OVERRIDE_HISTORY_FAILED');if(/INSERT.*pokemon_history|INSERT OR REPLACE INTO pokemon_analysis_observation/.test(sql)&&['sql_fail','rollback_fail'].includes(phase))throw Error('SQL_FAILED')},switchGroup=()=>{currentRevision={analysis_id:'B',source_image_ref:'image-B',revision_no:2};currentGroupId='group-B'};",
    "const snapshot=async()=>{if(!activeLease||!window)throw Error('SNAPSHOT_WITHOUT_ADMISSION');admission.push('SNAPSHOT');if(phase==='override_normal')groupOverrideState.get('group-A').custom_requirements.evolution_level_required=99;if(phase==='snapshot')switchGroup();if(phase==='mutate')currentRevision.analysis_id='B';if(phase==='reconciliation_after_snapshot')hold=true},begin=()=>{requireSQL();calls.push('BEGIN')},commit=()=>{requireSQL();calls.push('COMMIT')},persist=async options=>{requireSQL();if(options?.primaryMutationLease!==lease)throw Error('ACK_WITHOUT_EXACT_LEASE');calls.push('ACK');if(['ack_loss','override_ack_loss'].includes(phase))throw Error('ACK_LOST');if(phase==='ack')switchGroup()},rollback=()=>calls.push('LEGACY_ROLLBACK');",
    "const sealConfirmation=()=>calls.push('SEAL'),dispatchConfirmationTerminal=(reason,detail)=>calls.push({reason,detail}),canonical=()=>null,meaningful=v=>v!=null&&v!=='',trace=()=>{};",
    "const globalThis={PokemonSleepManualSaveAuthorityPromotionV042742:{getReconciliationHold:()=>hold?{status:'MANUAL_SAVE_RECONCILIATION_REQUIRED'}:null},dispatchEvent:e=>calls.push(e.detail)},CustomEvent=class{constructor(type,{detail}){this.detail=detail}};",
    "const PUBLIC_MASTER='PUBLIC_MASTER',PLAYER_OVERRIDE='PLAYER_OVERRIDE',CUSTOM_REQUIREMENTS='CUSTOM_REQUIREMENTS',CANNOT_EVOLVE='CANNOT_EVOLVE',PLAYER_EVOLUTION_OVERRIDE_TABLE_SQL='CREATE TABLE IF NOT EXISTS pokemon_evolution_override',nowIso=()=> 'synthetic-time';const groupOverrideState=new Map(phase.startsWith('override_')?[['group-A',{evolution_authority_mode:PLAYER_OVERRIDE,evolution_override_status:CUSTOM_REQUIREMENTS,custom_requirements:{evolution_level_required:23}}]]:[]);const dbRows=()=>{requireSQL();return []};",
    evolutionBody,
    applyBody,
    "return applyConfirmed().then(()=>({calls,status,admission,uncertain,window}));"
  ].join('\n'));
  for(const mode of ['hold','new']){
    for(const phase of ['deny','lock_drift','snapshot','mutate','reconciliation','reconciliation_after_snapshot']){
      const stale=await probeApply(phase,mode);assert.deepEqual(stale.calls,[],'changed or unresolved group/receipt before SQL must never write or terminate');
      assert.equal(stale.window,false);if(['deny','lock_drift','reconciliation'].includes(phase))assert.ok(!stale.admission.includes('SNAPSHOT'));
    }
    const normal=await probeApply('none',mode),late=await probeApply('ack',mode);
    for(const result of [normal,late]){
      assert.deepEqual(result.admission.slice(0,3),['WINDOW','LEASE','SNAPSHOT']);
      const observation=result.calls.find(x=>x?.sql?.includes('pokemon_analysis_observation'));
      assert.equal(observation?.args[0],'obs:A:1');assert.equal(observation?.args[3],'image-A');assert.equal(observation?.args[4],'A');
      assert.equal(result.calls.find(x=>x?.reason)?.detail.group_id,'group-A');
      assert.equal(result.calls.find(x=>x?.reason)?.detail.analysis_id,'A');
      assert.equal(result.calls.filter(x=>x==='ACK').length,1);assert.equal(result.uncertain,false);assert.equal(result.window,false);
    }
    assert.ok(normal.calls.includes('SEAL'));assert.ok(!late.calls.includes('SEAL'),'late ACK must not seal another review');
    for(const phase of ['sql_fail','rollback_fail','ack_loss']){
      const failed=await probeApply(phase,mode);assert.ok(!failed.calls.some(x=>x?.reason));assert.ok(!failed.calls.includes('SEAL'));assert.equal(failed.window,false);
      assert.equal(failed.uncertain,phase!=='sql_fail');
      assert.equal(failed.calls.filter(x=>x?.sql==='ROLLBACK').length,phase==='ack_loss'?0:1);
      assert.equal(failed.calls.filter(x=>x==='ACK').length,phase==='ack_loss'?1:0);
    }
  }
  // Actual extracted Evolution SQL must run inside the same admitted span.
  const override=await probeApply('override_normal','new');
  const upsert=override.calls.find(x=>x?.sql?.includes('INSERT INTO pokemon_evolution_override'));
  assert.equal(upsert?.args[5],23,'freeze override before snapshot mutates UI state');
  const hist=override.calls.findIndex(x=>x?.args?.[2]==='player_evolution_override_applied');
  assert.ok(hist>override.calls.indexOf('BEGIN')&&hist<override.calls.indexOf('COMMIT'));
  assert.equal(override.calls.filter(x=>x==='ACK').length,1);
  assert.equal(override.uncertain,false);
  for(const phase of ['override_history_fail','override_ack_loss']){
    const result=await probeApply(phase,'new');
    assert.ok(result.calls.some(x=>x?.sql?.includes('INSERT INTO pokemon_evolution_override')));
    assert.ok(!result.calls.some(x=>x?.reason));assert.ok(!result.calls.includes('SEAL'));
    assert.equal(result.calls.filter(x=>x?.sql==='ROLLBACK').length,phase==='override_history_fail'?1:0);
    assert.equal(result.calls.filter(x=>x==='ACK').length,phase==='override_ack_loss'?1:0);
    assert.equal(result.uncertain,phase==='override_ack_loss');assert.equal(result.window,false);
  }
  const holdOverride=await probeApply('override_normal','hold');
  assert.ok(!holdOverride.calls.some(x=>x?.sql?.includes('pokemon_evolution_override')));
  assert.equal(holdOverride.calls.filter(x=>x==='ACK').length,1);
  console.log('PASS_G265_CONFIRMATION_EVOLUTION_SHARED_TRANSACTION_FROZEN_AND_FAILURE');
  console.log('PASS_G265_CONFIRMATION_PRODUCTION_PRIMARY_LEASE_ROLLBACK_ACK_GUARD');
  const terminalBody=coreSource.slice(coreSource.indexOf('function closeTerminalGroup('),coreSource.indexOf("\nglobalThis.addEventListener('pokemon-sleep:analysis-confirmation-terminal'"));
  const probeTerminal=new Function("id",[
    "let activeGroupId='B';const groups=new Map([['A',{status:'pending'}],['B',{status:'pending'}]]),nowIso=()=> 'now',trace=()=>{},publishNavigation=()=>{},closeActiveGroup=()=>{groups.get(activeGroupId).status='closed'};",
    terminalBody,
    "closeTerminalGroup({group_id:id,reason:'applied'});return [...groups.values()].map(x=>x.status)"
  ].join('\n'));
  assert.deepEqual(probeTerminal('A'),['closed','pending']);assert.deepEqual(probeTerminal('missing'),['pending','pending']);assert.deepEqual(probeTerminal('B'),['pending','closed']);
  console.log('PASS_G265_CONFIRMATION_APPLY_FROZEN_RECEIPT_AND_TERMINAL_ROUTING');

  // Actual Manual Save promotion function, with controlled reentrant callbacks.
  // No SQLite or real player data. Compensating writes must never follow active-group drift.
  const manualSource=await readFile(new URL('../assets/js/explicit-manual-draft-save-v042737.js',import.meta.url),'utf8');
  const manualHelpers=manualSource.slice(manualSource.indexOf('export function revisionAuthorityMatches'),manualSource.indexOf('export function classifyFormSnapshot')).replace('export function','function');
  const manualBody=manualSource.slice(manualSource.indexOf('export function promoteExplicitManualSaveAuthority('),manualSource.indexOf('\nexport function createManualSaveReconciliationGuard')).replace('export function','function');
  const probeManual=new Function('phase',[
    "const text=v=>String(v??'').trim(),clone=v=>v==null?v:JSON.parse(JSON.stringify(v)),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);",
    "const MANUAL_SAVE_AUTHORITY_PROMOTION_REASON='explicit_manual_save_authority_promotion_v042742',EXPLICIT_MANUAL_DRAFT_SAVE_REASON='explicit_manual_save_v042738',productionCoreDraftWriter=null,productionCoreWriterLoadError=null;",
    manualHelpers,manualBody,
    "const state={active_group_id:'A',groups:[{id:'A',draft:{level:10},latest_revision:{analysis_id:'a',revision_no:1,source_image_ref:'a'}},{id:'B',draft:{level:20},latest_revision:{analysis_id:'b',revision_no:1,source_image_ref:'b'}}]},writes=[];",
    "const coreWriter=(draft,{reason})=>{const g=state.groups.find(g=>g.id===state.active_group_id);g.draft=clone(draft);writes.push({id:g.id,level:draft.level,reason});const receipt=clone(g);if(writes.length===1){if(phase==='switch')state.active_group_id='B';if(phase==='revision')g.latest_revision.revision_no=2;if(phase==='draft')g.draft.level=99;}return receipt};",
    "let closes=0,accepts=0;const form={close(){closes++;if(phase==='closeSwitch'&&closes===1)state.active_group_id='B'},acceptCoreDraft(id,draft){accepts++;if(phase==='acceptSwitch'&&accepts===1)state.active_group_id='B';if(phase==='rollback'&&accepts===1)return {draft:{level:-1}};return {draft}}};",
    "const result=promoteExplicitManualSaveAuthority({scope:{PokemonSleepReviewGroupAuthorityV042718:form},consistency:{getState:()=>clone(state)},expected:{group_id:'A',analysis_id:'a',revision_no:1,source_image_ref:'a'},draft:{level:11},coreWriter});return {result,state,writes};"
  ].join('\n'));
  for(const phase of ['switch','revision','draft','closeSwitch','acceptSwitch']){
    const result=probeManual(phase);
    assert.equal(result.result.ok,false,phase);
    assert.equal(result.result.rollback_ok,false,phase);
    assert.equal(result.result.reconciliation_required,true,phase);
    assert.equal(result.state.groups[1].draft.level,20,phase+' must preserve unrelated B');
    assert.equal(result.writes.length,1,phase+' must not blindly compensate');
  }
  const manualNormal=probeManual('normal');assert.equal(manualNormal.result.ok,true);assert.equal(manualNormal.state.groups[0].draft.level,11);assert.equal(manualNormal.writes.length,1);
  const manualRollback=probeManual('rollback');assert.equal(manualRollback.result.ok,false);assert.equal(manualRollback.result.rollback_ok,true);assert.equal(manualRollback.result.reconciliation_required,false);assert.equal(manualRollback.state.groups[0].draft.level,10);assert.deepEqual(manualRollback.writes.map(w=>w.id),['A','A']);

  const coreReceiptBody=coreSource.slice(coreSource.indexOf('function replaceActiveDraft('),coreSource.indexOf('\nfunction navigateReviewGroup('));
  const probeCoreReceipt=new Function('captureReceipt',[
    "const clone=v=>JSON.parse(JSON.stringify(v)),group={id:'A',draft:{level:10},identity_context:null},activeGroup=()=>group,nowIso=()=> 'now',trace=()=>{group.draft.level=99};",
    coreReceiptBody,
    "const receipt=replaceActiveDraft({level:11},{captureReceipt});return {receiptLevel:receipt.draft.level,liveLevel:group.draft.level};"
  ].join('\n'));
  assert.deepEqual(probeCoreReceipt(true),{receiptLevel:11,liveLevel:99});
  assert.deepEqual(probeCoreReceipt(false),{receiptLevel:99,liveLevel:99});
  console.log('PASS_G265_MANUAL_SAVE_COMPENSATION_AUTHORITY_ISOLATION');

  // Resume the negative-first consumer specimen from Issue #861 checkpoint
  // 7379617161; run actual UI functions with synthetic DOM/authority inputs.
  {
    const s=manualSource;
const l=s.split('\n');
const a=l.findIndex(x=>x.startsWith('  const acceptDetail='));
const b=l.findIndex(x=>x.startsWith('  function saveManual()'));
const c=l.findIndex(x=>x.startsWith('  const guardAction='));
assert.ok(a>=0&&b>a&&c>b,'actual consumer boundaries');
const policy=s.slice(s.indexOf('export function confirmationActionPolicy'),s.indexOf('\nfunction nodeValue')).replace('export function','function');
const helper=s.slice(s.indexOf('export function createManualSaveReconciliationGuard'),s.indexOf('\nexport function installExplicitManualDraftSave')).replace('export function','function');
const build=new Function([
  policy,
  "const scope={},clone=v=>JSON.parse(JSON.stringify(v)),text=v=>String(v??'').trim(),touched=new Set(['field:level']);let authority={group_id:'A',analysis_id:'a',revision_no:1},authoritativeDraft={level:10},lastStatus=null,lastDriftSignature='';",
  "const root=()=>({}),trace=()=>{},mount=()=>{},traceSystemDrift=()=>{},setStatus=(message,kind)=>{lastStatus={message,kind}},isLegacyCorrectedConfirmationEvent=()=>false,revisionAuthorityFromDetail=d=>({group_id:d.group_id,analysis_id:d.revision.analysis_id,revision_no:d.revision.revision_no}),repairDraft=d=>clone(d.draft),currentClassification=()=>({manual_dirty:touched.size>0,unauthorized_drift:false,manual_keys:[...touched],unauthorized_keys:[]}),revisionAuthorityMatches=()=>({ok:true,group:{draft:{level:10}}}),consistency={getState:()=>({})},applyManualPatch=()=>({level:11}),rawPromotion=()=>({ok:false,status:'GROUP_MISMATCH',rollback_ok:false,reconciliation_required:true}),persistManualDraft=(draft,expected)=>reconciliation.run(expected,rawPromotion);",
  helper,
  "const reconciliation=createManualSaveReconciliationGuard(),refreshDirtyStatus=()=>{};",
  l[a],l.slice(b,c).join('\n'),l[c],
  "let saved=saveManual(),firstBlocked=false,secondBlocked=false;",
  "guardAction({target:{id:'applyConfirmedAnalysis'},preventDefault(){firstBlocked=true}});",
  "acceptDetail({group_id:'A',revision:{analysis_id:'a',revision_no:1},draft:{level:11}},'group_selected');",
  "guardAction({target:{id:'applyConfirmedAnalysis'},preventDefault(){secondBlocked=true}});",
  "const originalHold=reconciliation.getHold('A');acceptDetail({group_id:'B',revision:{analysis_id:'b',revision_no:1},draft:{level:20}},'group_selected');let unrelatedBlocked=false;guardAction({target:{id:'applyConfirmedAnalysis'},preventDefault(){unrelatedBlocked=true}});acceptDetail({group_id:'A',revision:{analysis_id:'a2',revision_no:2},draft:{level:12}},'revision_merged');let newerBlocked=false;guardAction({target:{id:'applyConfirmedAnalysis'},preventDefault(){newerBlocked=true}});return {saved,firstBlocked,secondBlocked,originalHold,unrelatedBlocked,newerBlocked};"
].join('\n'));
const actual=build();
assert.equal(actual.saved.reconciliation_required,true);
assert.equal(actual.firstBlocked,true);
assert.equal(actual.secondBlocked,true,'unresolved reconciliation cannot be cleared by same-group selected event');
assert.equal(actual.unrelatedBlocked,false);assert.equal(actual.newerBlocked,true);assert.equal(actual.originalHold.analysis_id,'a');

    const factory=new Function('text','clone',helper+'\nreturn createManualSaveReconciliationGuard;')(v=>String(v??'').trim(),v=>JSON.parse(JSON.stringify(v)));
    const g=factory(),expected={group_id:'A',analysis_id:'a',revision_no:1,source_image_ref:'img-a'};
    let calls=0;const success=g.run(expected,()=>{calls++;assert.equal(g.getHold('A').status,'PROMOTION_IN_FLIGHT');assert.equal(g.run(expected,()=>{calls++;}).ok,false);return {ok:true};});
    assert.equal(success.ok,true);assert.equal(calls,1);assert.equal(g.getHold('A'),null);
    assert.equal(g.run(expected,()=>({ok:false,rollback_ok:true,reconciliation_required:false})).ok,false);assert.equal(g.getHold('A'),null);
    assert.equal(g.run(expected,()=>{throw Error('uncertain')}).reconciliation_required,true);assert.equal(g.getHold('A').source_image_ref,'img-a');assert.equal(g.getHold('B'),null);
    assert.equal(g.run({...expected,revision_no:2},()=>{throw Error('must not run')}).status,'MANUAL_SAVE_RECONCILIATION_REQUIRED');
    console.log('PASS_G265_MANUAL_SAVE_RECONCILIATION_GUARD');
  }

} finally {await rm(dir,{recursive:true,force:true});}
