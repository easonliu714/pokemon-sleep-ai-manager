import {rows,run,persist,snapshot,begin,commit} from './database.js';
import {withPrimarySqliteMutationLock} from './storage.js';
import {beginSqliteExclusiveWriteWindow,withSqliteCoordinatedMutation} from './sqlite-direct-write-window-guard.js';
import {localIso} from './time-utils.js';

export const ANALYSIS_TARGET_IDENTITY_VERSION='analysis-target-identity-2026-08-19-c-existing-baseline';
export const ANALYSIS_TARGET_CONTEXT_SCHEMA='pokemon-sleep-analysis-target-context/1.1';
export const EXISTING_BASELINE_SCHEMA='pokemon-sleep-existing-pokemon-baseline/1.0';

const TABLE_SQL=`CREATE TABLE IF NOT EXISTS image_analysis_target_binding(
  analysis_id TEXT PRIMARY KEY,
  target_mode TEXT NOT NULL,
  target_pokemon_id TEXT,
  target_pokemon_instance_id TEXT,
  capture_group_id TEXT,
  target_species_snapshot TEXT,
  target_label_snapshot TEXT,
  created_at TEXT NOT NULL
)`;
let activeContext=null;
let confirmationObserver=null;

const uuid=prefix=>`${prefix}-${globalThis.crypto?.randomUUID?.()||`${Date.now()}-${Math.random().toString(16).slice(2)}`}`;
const now=()=>localIso();
const clone=value=>value?JSON.parse(JSON.stringify(value)):null;
const text=value=>String(value??'').trim();
const nullable=value=>value===undefined?'':value;
const canonicalMainSkill=value=>text(value).replace(/樹果速增/g,'樹果遽增')||null;
const trace=(event,detail={})=>{
  const safe={...detail};
  delete safe.target_pokemon_id;
  delete safe.target_pokemon_instance_id;
  delete safe.capture_group_id;
  delete safe.baseline_reference;
  globalThis.UpdateCenterLiveDebug?.record?.(event,safe);
  globalThis.DebugTrace?.record?.('analysis_target',event,{status:'completed',details:safe});
};

function ensureBindingTable(){
  run(TABLE_SQL);
  run('CREATE INDEX IF NOT EXISTS idx_image_analysis_target_binding_instance ON image_analysis_target_binding(target_pokemon_instance_id,target_mode)');
  run('CREATE INDEX IF NOT EXISTS idx_image_analysis_target_binding_capture ON image_analysis_target_binding(capture_group_id,target_mode)');
}

export function listActivePokemonAnalysisTargets(){
  return rows(`SELECT pokemon_id,pokemon_instance_id,species,current_species,original_label,nickname,level,sp
    FROM pokemon WHERE status='active'
    ORDER BY CASE rating WHEN 'S+' THEN 1 WHEN 'S' THEN 2 WHEN 'A' THEN 3 WHEN 'B' THEN 4 ELSE 9 END,level DESC,species`)
    .map(row=>({
      ...row,
      target_species:row.current_species||row.species,
      target_label:row.original_label||row.nickname||row.current_species||row.species||'未命名',
    }));
}

export function buildExistingPokemonBaselineReference(pokemonId){
  const row=rows('SELECT * FROM pokemon WHERE pokemon_id=?',[pokemonId])[0]||null;
  if(!row)return null;
  const ingredients=rows('SELECT unlock_level,ingredient_name,quantity FROM pokemon_ingredients WHERE pokemon_id=? ORDER BY unlock_level',[pokemonId])
    .map(item=>({unlock_level:Number(item.unlock_level),ingredient_name:text(item.ingredient_name)||null,quantity:item.quantity==null?null:Number(item.quantity)}));
  const subskills=rows('SELECT unlock_level,subskill_name,is_unlocked FROM pokemon_subskills WHERE pokemon_id=? ORDER BY unlock_level',[pokemonId])
    .map(item=>({unlock_level:Number(item.unlock_level),subskill_name:text(item.subskill_name)||null,is_unlocked:Number(item.is_unlocked)===1}));
  return Object.freeze({
    schema:EXISTING_BASELINE_SCHEMA,
    authority:'PLAYER_SQLITE_CURRENT_REFERENCE',
    evidence_role:'REFERENCE_ONLY_NOT_IMAGE_EVIDENCE',
    immutable_reference:true,
    display_identity_excluded:true,
    private_platform_ids_excluded:true,
    species:text(row.current_species||row.species)||null,
    level:row.level==null?null:Number(row.level),
    sp:row.sp==null?null:Number(row.sp),
    specialty:text(row.specialty)||null,
    type:text(row.type)||null,
    nature:text(row.nature)||null,
    nature_bonus:text(row.nature_bonus)||null,
    nature_penalty:text(row.nature_penalty)||null,
    main_skill:canonicalMainSkill(row.main_skill),
    main_skill_level:row.main_skill_level==null?null:Number(row.main_skill_level),
    main_skill_description:text(row.main_skill_description)||null,
    helper_seconds:row.helper_seconds==null?null:Number(row.helper_seconds),
    carry_limit:row.carry_limit==null?null:Number(row.carry_limit),
    favorite_berry:text(row.favorite_berry)||null,
    sleep_hours:row.sleep_hours==null?null:Number(row.sleep_hours),
    sleep_time_text:text(row.sleep_time_text)||null,
    registered_at:text(row.registered_at)||null,
    obtained_at:text(row.obtained_at)||null,
    is_favorite:row.is_favorite==null?null:Boolean(Number(row.is_favorite)),
    ingredients,
    subskills,
  });
}

// G265 #861: admit the loaded primary revision BEFORE snapshot or SQL.
// Keep the same lease through durable ACK; quarantine uncertain outcomes.
async function ensurePokemonInstanceId(pokemonId){
  const close=beginSqliteExclusiveWriteWindow();
  let acknowledged=false;
  const readActive=()=>{
    const row=rows('SELECT * FROM pokemon WHERE pokemon_id=?',[pokemonId])[0]||null;
    if(!row)throw new Error('找不到指定的既有寶可夢');
    if(row.status!=='active')throw new Error('只能將圖片綁定到目前 active 的寶可夢');
    return row;
  };
  try{
    const initial=readActive();
    // An existing ID is a read-only no-op, unless the page is quarantined.
    if(text(initial.pokemon_instance_id)){acknowledged=true;return initial;}
    return await withPrimarySqliteMutationLock(async lease=>{
      const before=readActive();
      if(text(before.pokemon_instance_id)){acknowledged=true;return before;}
      const instanceId=uuid('pkm');
      await snapshot(`analysis_target_identity:${pokemonId}`);
      let begun=false,after;
      try{
        withSqliteCoordinatedMutation(()=>{
          begin();begun=true;
          const at=now(),sourceUpdateId=`platform-identity:${instanceId}`;
          run('UPDATE pokemon SET pokemon_instance_id=?,last_updated_at=?,source_update_id=? WHERE pokemon_id=?',[instanceId,at,sourceUpdateId,pokemonId]);
          after=rows('SELECT * FROM pokemon WHERE pokemon_id=?',[pokemonId])[0];
          run('INSERT INTO pokemon_history(pokemon_id,event_at,event_type,before_json,after_json,reason,source_update_id) VALUES(?,?,?,?,?,?,?)',[
            pokemonId,at,'platform_identity_assigned',JSON.stringify(before),JSON.stringify(after),'v0.4.27.15+：為既有寶可夢建立穩定 pokemon_instance_id，供圖片更新綁定。',sourceUpdateId,
          ]);
          commit();begun=false;
        });
      }catch(originalError){
        if(begun){
          // database.rollback() suppresses driver errors; preserve both causes.
          try{withSqliteCoordinatedMutation(()=>run('ROLLBACK'));}
          catch(cause){throw Object.assign(new Error('ANALYSIS_TARGET_IDENTITY_ROLLBACK_UNVERIFIED_RELOAD_REQUIRED'),{
            code:'ANALYSIS_TARGET_IDENTITY_ROLLBACK_UNVERIFIED_RELOAD_REQUIRED',cause,originalError,
          });}
        }
        throw originalError;
      }
      // SQL COMMIT is not a durable ACK. Do not blindly roll back or retry.
      await withSqliteCoordinatedMutation(()=>persist({primaryMutationLease:lease}));
      acknowledged=true;
      trace('analysis_target_instance_id_assigned',{mode:'existing',has_target_instance_id:true});
      return after;
    });
  }finally{close({uncertainOutcome:!acknowledged});}
}

export async function createExistingPokemonAnalysisContext(pokemonId){
  const row=await ensurePokemonInstanceId(pokemonId);
  const baselineReference=buildExistingPokemonBaselineReference(row.pokemon_id);
  const context={
    schema:ANALYSIS_TARGET_CONTEXT_SCHEMA,
    version:ANALYSIS_TARGET_IDENTITY_VERSION,
    mode:'existing',
    target_pokemon_id:row.pokemon_id,
    target_pokemon_instance_id:row.pokemon_instance_id,
    capture_group_id:null,
    target_species_snapshot:row.current_species||row.species||null,
    target_label_snapshot:row.original_label||row.nickname||row.current_species||row.species||null,
    baseline_reference:baselineReference,
    baseline_reference_provider_visible:true,
    created_at:now(),
    provider_visible:false,
  };
  trace('analysis_target_context_created',{mode:'existing',has_target_instance_id:true,provider_visible:false,baseline_reference_provider_visible:true,baseline_field_count:Object.keys(baselineReference||{}).length});
  return Object.freeze(context);
}

export function createNewPokemonAnalysisContext(){
  const context={
    schema:ANALYSIS_TARGET_CONTEXT_SCHEMA,
    version:ANALYSIS_TARGET_IDENTITY_VERSION,
    mode:'new',
    target_pokemon_id:null,
    target_pokemon_instance_id:null,
    capture_group_id:uuid('capture'),
    target_species_snapshot:null,
    target_label_snapshot:null,
    baseline_reference:null,
    baseline_reference_provider_visible:false,
    created_at:now(),
    provider_visible:false,
  };
  trace('analysis_target_context_created',{mode:'new',has_capture_group:true,provider_visible:false,baseline_reference_provider_visible:false});
  return Object.freeze(context);
}

export function setActiveAnalysisTargetContext(context){
  activeContext=context?clone(context):null;
  globalThis.PokemonSleepAnalysisTargetContext=activeContext?Object.freeze(clone(activeContext)):null;
  trace('analysis_target_context_activated',{mode:activeContext?.mode||null,active:Boolean(activeContext),provider_visible:false,baseline_reference_provider_visible:Boolean(activeContext?.baseline_reference_provider_visible)});
  return getActiveAnalysisTargetContext();
}

export function clearActiveAnalysisTargetContext(){
  const previous=activeContext?.mode||null;
  activeContext=null;
  globalThis.PokemonSleepAnalysisTargetContext=null;
  trace('analysis_target_context_cleared',{previous_mode:previous});
}

export function getActiveAnalysisTargetContext(){return clone(activeContext);}

export function analysisTargetIdentityKey(context){
  if(!context)return null;
  if(context.mode==='existing'&&text(context.target_pokemon_instance_id))return `existing:${context.target_pokemon_instance_id}`;
  if(context.mode==='new'&&text(context.capture_group_id))return `new:${context.capture_group_id}`;
  return null;
}

export function resolveRevisionAnalysisTarget(revision){
  if(revision?.identity_context)return clone(revision.identity_context);
  if(!revision?.analysis_id)return null;
  // Read-only lookup: historical unbound revisions must not trigger schema writes.
  if(!rows("SELECT name FROM sqlite_master WHERE type='table' AND name='image_analysis_target_binding'").length)return null;
  const row=rows('SELECT * FROM image_analysis_target_binding WHERE analysis_id=?',[revision.analysis_id])[0]||null;
  if(!row)return null;
  return {
    schema:ANALYSIS_TARGET_CONTEXT_SCHEMA,
    version:ANALYSIS_TARGET_IDENTITY_VERSION,
    mode:row.target_mode,
    target_pokemon_id:row.target_pokemon_id||null,
    target_pokemon_instance_id:row.target_pokemon_instance_id||null,
    capture_group_id:row.capture_group_id||null,
    target_species_snapshot:row.target_species_snapshot||null,
    target_label_snapshot:row.target_label_snapshot||null,
    baseline_reference:row.target_mode==='existing'&&row.target_pokemon_id?buildExistingPokemonBaselineReference(row.target_pokemon_id):null,
    baseline_reference_provider_visible:row.target_mode==='existing',
    created_at:row.created_at,
    provider_visible:false,
  };
}

// Resolve the established exact per-image authority before awaiting admission.
// Missing exact context retains the raw revision explicitly unbound; never
// inherit a different active item. Single-target legacy behavior is retained.
export function captureRevisionTargetContext(imageSha256){
  // Use the already-installed exact resolver. Do not eagerly import its
  // side-effectful capture listener ahead of the historical startup order.
  const resolved=globalThis.PokemonSleepRevisionBoundTargetContextV042734?.resolveExactRevisionContext?.({image_sha256:imageSha256});
  const batchActive=Boolean(resolved?.batch_active||Number(globalThis.PokemonSleepPerImageRuntimeContextV042733?.getState?.()?.selected_count||0)>0);
  if(batchActive&&!resolved?.context)return {status:'UNBOUND_NO_EXACT_CONTEXT',context:null};
  const context=clone(resolved?.context||activeContext);
  if(!context)return {status:'UNBOUND_NO_CONTEXT',context:null};
  if(!analysisTargetIdentityKey(context)||(context.mode==='existing'&&!text(context.target_pokemon_id)))
    throw Error('ANALYSIS_REVISION_TARGET_IDENTITY_INVALID');
  return {status:'BOUND_ATOMIC',context};
}
// Only called inside saveAnalysisRevision's admitted transaction. A duplicate
// analysis ID fails closed instead of replacing a previously bound target.
export function insertRevisionTargetBinding(analysisId,context){
  if(context.mode==='existing'){
    const target=rows("SELECT pokemon_instance_id FROM pokemon WHERE pokemon_id=? AND status='active'",[context.target_pokemon_id])[0];
    if(!target||target.pokemon_instance_id!==context.target_pokemon_instance_id)
      throw Error('ANALYSIS_REVISION_TARGET_INSTANCE_MISMATCH');
  }
  ensureBindingTable();
  run(`INSERT INTO image_analysis_target_binding(
    analysis_id,target_mode,target_pokemon_id,target_pokemon_instance_id,capture_group_id,target_species_snapshot,target_label_snapshot,created_at
  ) VALUES(?,?,?,?,?,?,?,?)`,[
    analysisId,context.mode,context.target_pokemon_id??null,context.target_pokemon_instance_id??null,context.capture_group_id??null,
    context.target_species_snapshot??null,context.target_label_snapshot??null,context.created_at||now(),
  ]);
}
function currentConfirmationContext(){
  const state=globalThis.PokemonSleepMultiCaptureConsistency?.getState?.();
  const active=state?.groups?.find(row=>row.id===state.active_group_id)||null;
  return active?.identity_context||active?.draft?.analysis_target_context||null;
}

function ensureConfirmationIdentityNotice(root,context){
  let notice=root.querySelector('#analysisPlatformIdentityNotice');
  if(!notice){notice=document.createElement('div');notice.id='analysisPlatformIdentityNotice';notice.className='notice success';const fieldset=root.querySelector('fieldset');fieldset?.insertAdjacentElement('beforebegin',notice);}
  if(!notice)return;
  if(context.mode==='existing')notice.innerHTML=`<strong>Platform Identity Authority</strong><br>本次確認已鎖定既有寶可夢：${text(context.target_label_snapshot||context.target_species_snapshot)||'既有成員'}。AI/OCR 名稱只做一致性查核，不可切換寫入目標。既有 SQLite 詳細資料只作唯讀 Baseline Reference；圖片未顯示的欄位不得因 Baseline 而被宣稱為新 Evidence。`;
  else notice.innerHTML='<strong>Platform Identity Authority</strong><br>本次確認已鎖定「新增寶可夢」Capture Group；人工確認完成後才建立新的 pokemon_instance_id。';
}

function enforceConfirmationTarget({beforeApply=false}={}){
  const root=document.querySelector('#analysisConfirmationWorkbench .analysis-confirmation');
  const context=currentConfirmationContext();
  if(!root||!context||!['existing','new'].includes(context.mode))return false;
  const radios=[...root.querySelectorAll('input[name="analysisTarget"]')];
  const newRadio=radios.find(node=>node.value==='new');
  const existingRadio=radios.find(node=>node.value==='existing');
  const holdRadio=radios.find(node=>node.value==='hold');
  const existingSelect=root.querySelector('#analysisExistingPokemon');
  const holding=Boolean(holdRadio?.checked);
  if(context.mode==='existing'){
    if(!holding&&existingRadio)existingRadio.checked=true;
    if(newRadio)newRadio.disabled=true;
    if(existingRadio)existingRadio.disabled=false;
    if(existingSelect){existingSelect.value=context.target_pokemon_id||'';existingSelect.disabled=true;}
  }else{
    if(!holding&&newRadio)newRadio.checked=true;
    if(existingRadio)existingRadio.disabled=true;
    if(newRadio)newRadio.disabled=false;
    if(existingSelect){existingSelect.value='';existingSelect.disabled=true;}
  }
  if(holdRadio)holdRadio.disabled=false;
  ensureConfirmationIdentityNotice(root,context);
  if(beforeApply&&holding)trace('analysis_confirmation_platform_target_hold',{mode:context.mode});
  else if(beforeApply)trace('analysis_confirmation_platform_target_enforced',{mode:context.mode,platform_identity_authority:true});
  return true;
}

function bindConfirmationEnforcement(){
  if(typeof document==='undefined'||confirmationObserver)return;
  const schedule=()=>setTimeout(()=>enforceConfirmationTarget(),0);
  confirmationObserver=new MutationObserver(schedule);
  confirmationObserver.observe(document.documentElement,{subtree:true,childList:true});
  document.addEventListener('change',event=>{
    const node=event.target;if(!(node instanceof HTMLInputElement)||node.name!=='analysisTarget')return;
    const context=currentConfirmationContext();if(!context)return;
    if(node.value==='hold')return;
    if(context.mode==='existing'&&node.value!=='existing')enforceConfirmationTarget();
    if(context.mode==='new'&&node.value!=='new')enforceConfirmationTarget();
  },true);
  document.addEventListener('click',event=>{
    const target=event.target instanceof Element?event.target.closest('#applyConfirmedAnalysis'):null;
    if(target)enforceConfirmationTarget({beforeApply:true});
  },true);
  globalThis.addEventListener?.('pokemon-sleep:analysis-confirmation-group-selected',schedule);
  globalThis.addEventListener?.('pokemon-sleep:analysis-confirmation-merged',schedule);
}

// The event is telemetry only; binding was already committed in the revision ACK.
globalThis.addEventListener?.('pokemon-sleep:analysis-revision-saved',event=>{
  const revision=event.detail?.revision||event.detail;
  if(revision?.identity_binding_status!=='BOUND_ATOMIC')return;
  const context=revision.identity_context;
  trace('analysis_revision_platform_identity_bound',{mode:context?.mode,analysis_type:revision.analysis_type||null,has_target_instance_id:Boolean(context?.target_pokemon_instance_id),has_capture_group:Boolean(context?.capture_group_id),baseline_reference_bound:Boolean(context?.baseline_reference)});
});
globalThis.PokemonSleepAnalysisTargetIdentity={
  version:ANALYSIS_TARGET_IDENTITY_VERSION,
  listActivePokemonAnalysisTargets,
  createExistingPokemonAnalysisContext,
  createNewPokemonAnalysisContext,
  setActiveAnalysisTargetContext,
  clearActiveAnalysisTargetContext,
  getActiveAnalysisTargetContext,
  buildExistingPokemonBaselineReference,
  analysisTargetIdentityKey,
  resolveRevisionAnalysisTarget,
  enforceConfirmationTarget,
};
bindConfirmationEnforcement();

export {TABLE_SQL};
