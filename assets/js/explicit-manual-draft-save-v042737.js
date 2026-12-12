export const EXPLICIT_MANUAL_DRAFT_SAVE_VERSION='v0.4.27.38-authoritative-draft-navigation-2026-08-25-a';
export const EXPLICIT_MANUAL_DRAFT_SAVE_REASON='explicit_manual_save_v042738';
export const SINGLE_CONFIRMATION_AUTHORITY_VERSION='v0.4.27.39-single-confirmation-authority-2026-08-25-a';
export const REVIEW_SESSION_AUTHORITY_VERSION='v0.4.27.40-review-session-authority-partial-merge-2026-08-26-a';
export const DATE_CONTROL_PROJECTION_VERSION='v0.4.27.41-authoritative-date-control-iso-display-2026-08-26-a';
export const MANUAL_SAVE_AUTHORITY_PROMOTION_VERSION='v0.4.27.42-manual-save-authority-promotion-2026-08-26-a';
export const MANUAL_SAVE_AUTHORITY_PROMOTION_REASON='explicit_manual_save_authority_promotion_v042742';

const clone=value=>value==null?value:JSON.parse(JSON.stringify(value));
const text=value=>String(value??'').trim();
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const trace=(scope,event,detail={})=>{
  const payload={version:EXPLICIT_MANUAL_DRAFT_SAVE_VERSION,single_confirmation_authority_version:SINGLE_CONFIRMATION_AUTHORITY_VERSION,review_session_authority_version:REVIEW_SESSION_AUTHORITY_VERSION,date_control_projection_version:DATE_CONTROL_PROJECTION_VERSION,manual_save_authority_promotion_version:MANUAL_SAVE_AUTHORITY_PROMOTION_VERSION,...detail};
  scope.UpdateCenterLiveDebug?.record?.(event,payload);
  scope.DebugTrace?.record?.('ai_review',event,{status:detail.status||'completed',details:payload});
};

let productionCoreDraftWriter=null;
let productionCoreWriterLoadError=null;
if(typeof globalThis!=='undefined'&&typeof globalThis.document!=='undefined'){
  import('./data-consistency-multicapture.js').then(module=>{
    productionCoreDraftWriter=typeof module?.replaceActiveDraft==='function'?module.replaceActiveDraft:null;
    if(!productionCoreDraftWriter)productionCoreWriterLoadError='CORE_WRITER_EXPORT_MISSING';
  }).catch(error=>{productionCoreWriterLoadError=error?.message||String(error);});
}

export function isLegacyCorrectedConfirmationEvent(detail={}){return detail?.v042718_form_authority_corrected===true;}

export function revisionAuthorityFromDetail(detail={}){
  const revision=detail?.revision||{};
  return {group_id:text(detail?.group_id)||null,analysis_id:text(revision?.analysis_id)||null,revision_no:revision?.revision_no==null?null:Number(revision.revision_no),source_image_ref:text(revision?.source_image_ref)||null};
}

export function revisionAuthorityMatches(expected={},state={}){
  const groupId=text(expected?.group_id);
  if(!groupId)return {ok:false,status:'MISSING_GROUP_ID'};
  if(text(state?.active_group_id)!==groupId)return {ok:false,status:'GROUP_MISMATCH',expected_group_id:groupId,active_group_id:text(state?.active_group_id)||null};
  const group=(state?.groups||[]).find(row=>text(row?.id)===groupId);
  if(!group)return {ok:false,status:'GROUP_NOT_FOUND',expected_group_id:groupId};
  const latest=group.latest_revision||{};
  const expectedAnalysis=text(expected?.analysis_id),actualAnalysis=text(latest?.analysis_id);
  const expectedRevision=expected?.revision_no==null?null:Number(expected.revision_no);
  const actualRevision=latest?.revision_no==null?null:Number(latest.revision_no);
  if(!expectedAnalysis||expectedRevision==null)return {ok:false,status:'MISSING_REVISION_AUTHORITY'};
  if(expectedAnalysis!==actualAnalysis||expectedRevision!==actualRevision)return {ok:false,status:'STALE_REVISION',expected_analysis_id:expectedAnalysis,actual_analysis_id:actualAnalysis||null,expected_revision_no:expectedRevision,actual_revision_no:actualRevision};
  const expectedRef=text(expected?.source_image_ref),actualRef=text(latest?.source_image_ref);
  if(expectedRef&&actualRef&&expectedRef!==actualRef)return {ok:false,status:'SOURCE_IMAGE_MISMATCH',expected_source_image_ref:expectedRef,actual_source_image_ref:actualRef};
  return {ok:true,status:'AUTHORITY_MATCH',group};
}

function exactSourceAuthorityMatches(expected={},group={}){
  const expectedRef=text(expected?.source_image_ref),actualRef=text(group?.latest_revision?.source_image_ref);
  if(expectedRef===actualRef)return {ok:true,status:'SOURCE_IMAGE_MATCH'};
  return {ok:false,status:'SOURCE_IMAGE_MISMATCH',expected_source_image_ref:expectedRef||null,actual_source_image_ref:actualRef||null};
}

export function classifyFormSnapshot({expected={},current={},touched_keys=[]}={}){
  const touched=new Set(touched_keys||[]),manual=[],unauthorized=[];
  for(const key of new Set([...Object.keys(expected||{}),...Object.keys(current||{})])){
    if(same(expected?.[key],current?.[key]))continue;
    (touched.has(key)?manual:unauthorized).push(key);
  }
  return {clean:manual.length===0&&unauthorized.length===0,manual_dirty:manual.length>0,unauthorized_drift:unauthorized.length>0,manual_keys:manual,unauthorized_keys:unauthorized};
}

export function confirmationActionPolicy({action='',classification={}}={}){
  const manualDirty=Boolean(classification?.manual_dirty),systemDrift=Boolean(classification?.unauthorized_drift);
  return {allowed:!manualDirty,block_reason:manualDirty?'UNSAVED_MANUAL_CHANGES':null,discard_system_drift:systemDrift,prepare_authoritative_apply:action==='applyConfirmedAnalysis'&&systemDrift&&!manualDirty};
}

function nodeValue(node){
  if(!node)return null;
  if(node.type==='checkbox')return Boolean(node.checked);
  if(node.type==='number')return node.value===''?null:Number(node.value);
  return String(node.value??'').trim();
}
function normalizeDateControlValue(value){
  const raw=text(value);if(!raw)return '';
  let match=raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s].*)?$/);
  if(!match)match=raw.match(/^(\d{4})[\/\.](\d{1,2})[\/\.](\d{1,2})$/);
  if(!match)match=raw.match(/^(\d{4})年\s*(\d{1,2})月\s*(\d{1,2})日$/);
  if(!match)return '';
  const year=Number(match[1]),month=Number(match[2]),day=Number(match[3]);
  if(year<2000||year>2100||month<1||month>12||day<1||day>31)return '';
  const probe=new Date(Date.UTC(year,month-1,day));
  if(probe.getUTCFullYear()!==year||probe.getUTCMonth()!==month-1||probe.getUTCDate()!==day)return '';
  return `${String(year).padStart(4,'0')}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
}
function setNodeValue(node,value){if(!node)return;if(node.type==='checkbox'){node.checked=Boolean(value);return;}node.value=node.type==='date'?normalizeDateControlValue(value):(value==null?'':String(value));}
function nodeKey(node){if(node?.dataset?.field)return `field:${node.dataset.field}`;if(node?.dataset?.check)return `check:${node.dataset.check}`;return null;}
function rowAt(rows,level){return (Array.isArray(rows)?rows:[]).find(row=>Number(row?.unlock_level)===Number(level))||null;}
function expectedForField(draft,name,node){
  let match=name.match(/^ingredient_name_(\d+)$/);if(match)return text(rowAt(draft?.ingredients,match[1])?.ingredient_name);
  match=name.match(/^ingredient_qty_(\d+)$/);if(match){const value=rowAt(draft?.ingredients,match[1])?.quantity;return value==null?null:Number(value);}
  match=name.match(/^subskill_name_(\d+)$/);if(match)return text(rowAt(draft?.subskills,match[1])?.subskill_name);
  const value=draft?.[name];
  if(node?.type==='number')return value==null||value===''?null:Number(value);
  if(node?.type==='date')return normalizeDateControlValue(value);
  return text(value);
}
function expectedForCheck(draft,name){const match=name.match(/^sub_unlock_(\d+)$/);if(!match)return false;return Boolean(rowAt(draft?.subskills,match[1])?.is_unlocked);}

export function snapshotForm(root,draft={}){
  const expected={},current={};
  for(const node of root?.querySelectorAll?.('[data-field]')||[]){const key=nodeKey(node);if(!key)continue;expected[key]=expectedForField(draft,node.dataset.field,node);current[key]=nodeValue(node);}
  for(const node of root?.querySelectorAll?.('[data-check]')||[]){const key=nodeKey(node);if(!key)continue;expected[key]=expectedForCheck(draft,node.dataset.check);current[key]=Boolean(node.checked);}
  return {expected,current};
}

export function projectAuthoritativeForm(root,draft={}){
  const projected=[];
  for(const node of root?.querySelectorAll?.('[data-field]')||[]){const key=nodeKey(node);if(!key)continue;const expected=expectedForField(draft,node.dataset.field,node);if(!same(nodeValue(node),expected)){setNodeValue(node,expected);projected.push(key);}}
  for(const node of root?.querySelectorAll?.('[data-check]')||[]){const key=nodeKey(node);if(!key)continue;const expected=expectedForCheck(draft,node.dataset.check);if(Boolean(node.checked)!==Boolean(expected)){node.checked=Boolean(expected);projected.push(key);}}
  return projected;
}

function scalarFieldName(key){return key.startsWith('field:')?key.slice(6):null;}
function rebuildIngredientLevel(out,root,level){
  const rows=new Map((Array.isArray(out.ingredients)?out.ingredients:[]).map(row=>[Number(row.unlock_level),clone(row)]));
  const name=text(root.querySelector(`[data-field="ingredient_name_${level}"]`)?.value);const qtyNode=root.querySelector(`[data-field="ingredient_qty_${level}"]`);const quantity=qtyNode?.value===''||qtyNode==null?null:Number(qtyNode.value);
  if(!name)rows.delete(Number(level));else rows.set(Number(level),{unlock_level:Number(level),ingredient_name:name,quantity:Number.isFinite(quantity)?quantity:null});
  out.ingredients=[...rows.values()].sort((a,b)=>a.unlock_level-b.unlock_level);
}
function rebuildSubskillLevel(out,root,level){
  const rows=new Map((Array.isArray(out.subskills)?out.subskills:[]).map(row=>[Number(row.unlock_level),clone(row)]));
  const name=text(root.querySelector(`[data-field="subskill_name_${level}"]`)?.value);const unlocked=Boolean(root.querySelector(`[data-check="sub_unlock_${level}"]`)?.checked);
  if(!name)rows.delete(Number(level));else rows.set(Number(level),{unlock_level:Number(level),subskill_name:name,is_unlocked:unlocked?1:0});
  out.subskills=[...rows.values()].sort((a,b)=>a.unlock_level-b.unlock_level);
}

export function applyManualPatch(rawDraft={},root,manualKeys=[]){
  const out=clone(rawDraft)||{},ingredientLevels=new Set(),subskillLevels=new Set();
  for(const key of manualKeys||[]){
    const field=scalarFieldName(key);let match=field?.match(/^ingredient_(?:name|qty)_(\d+)$/);if(match){ingredientLevels.add(Number(match[1]));continue;}
    match=field?.match(/^subskill_name_(\d+)$/);if(match){subskillLevels.add(Number(match[1]));continue;}
    match=key.match(/^check:sub_unlock_(\d+)$/);if(match){subskillLevels.add(Number(match[1]));continue;}
    if(!field)continue;const node=root?.querySelector?.(`[data-field="${field}"]`);if(node)out[field]=nodeValue(node);
  }
  for(const level of ingredientLevels)rebuildIngredientLevel(out,root,level);for(const level of subskillLevels)rebuildSubskillLevel(out,root,level);return out;
}

function compatibleIngredient(a,b){
  if(text(a?.ingredient_name)!==text(b?.ingredient_name))return false;
  const aq=a?.quantity==null?null:Number(a.quantity),bq=b?.quantity==null?null:Number(b.quantity);
  return aq==null||bq==null||aq===bq;
}
function compatibleSubskill(a,b){return text(a?.subskill_name)===text(b?.subskill_name);}
export function mergeRowsByUnlockLevel(collections=[],kind='ingredients'){
  const slots=new Map(),conflicted=new Map();
  const compatible=kind==='subskills'?compatibleSubskill:compatibleIngredient;
  for(const rows of collections||[]){
    for(const raw of Array.isArray(rows)?rows:[]){
      const level=Number(raw?.unlock_level);if(!Number.isFinite(level)||!text(kind==='subskills'?raw?.subskill_name:raw?.ingredient_name))continue;
      const row=clone(raw);
      if(conflicted.has(level)){const list=conflicted.get(level);if(!list.some(v=>same(v,row)))list.push(row);continue;}
      const existing=slots.get(level);
      if(!existing){slots.set(level,row);continue;}
      if(!compatible(existing,row)){slots.delete(level);conflicted.set(level,[existing,row]);continue;}
      if(kind==='ingredients'&&existing.quantity==null&&row.quantity!=null)existing.quantity=row.quantity;
      if(kind==='subskills')existing.is_unlocked=(Number(existing.is_unlocked)||Number(row.is_unlocked))?1:0;
    }
  }
  return {rows:[...slots.values()].sort((a,b)=>Number(a.unlock_level)-Number(b.unlock_level)),conflicts:[...conflicted.entries()].map(([unlock_level,candidates])=>({field:`${kind}@${unlock_level}`,unlock_level,status:'REVIEW_REQUIRED_CROSS_IMAGE_CONFLICT',candidates}))};
}

export function repairPartialCollectionsFromRevisions(revisions=[],normalizeRevision=value=>value,draft={}){
  const normalized=(revisions||[]).map(revision=>normalizeRevision(revision)).filter(Boolean);
  const ingredients=mergeRowsByUnlockLevel(normalized.map(row=>row.ingredients||[]),'ingredients');
  const subskills=mergeRowsByUnlockLevel(normalized.map(row=>row.subskills||[]),'subskills');
  const out=clone(draft)||{};
  if(normalized.some(row=>Array.isArray(row.ingredients)&&row.ingredients.length))out.ingredients=ingredients.rows;
  if(normalized.some(row=>Array.isArray(row.subskills)&&row.subskills.length))out.subskills=subskills.rows;
  out.v042740_partial_collection_conflicts=[...ingredients.conflicts,...subskills.conflicts];
  return out;
}

export function shouldRestoreReviewFocus(beforeActiveGroupId,afterActiveGroupId,state={}){
  const before=text(beforeActiveGroupId),after=text(afterActiveGroupId);
  if(!before||!after||before===after)return false;
  const group=(state?.groups||[]).find(row=>text(row?.id)===before);
  return Boolean(group&&group.status!=='closed');
}

export function rebindVisibleAuthorityForSave(consistency,expected={}){
  if(!consistency||typeof consistency.getState!=='function')return {ok:false,status:'CONSISTENCY_NOT_READY'};
  const state=consistency.getState(),group=(state?.groups||[]).find(row=>text(row?.id)===text(expected?.group_id));
  if(!group)return {ok:false,status:'GROUP_NOT_FOUND'};
  const latest=group.latest_revision||{};
  if(text(latest.analysis_id)!==text(expected?.analysis_id)||Number(latest.revision_no)!==Number(expected?.revision_no))return {ok:false,status:'STALE_REVISION'};
  const er=text(expected?.source_image_ref),ar=text(latest?.source_image_ref);
  if(er&&ar&&er!==ar)return {ok:false,status:'SOURCE_IMAGE_MISMATCH'};
  if(text(state.active_group_id)!==text(expected.group_id))consistency.selectGroup?.(expected.group_id,{reason:'v042740_explicit_save_rebind_visible_authority'});
  return revisionAuthorityMatches(expected,consistency.getState());
}

// G265: core/form promotion is session authority only, not SQLite/IDB durable ACK.
export function promoteExplicitManualSaveAuthority({scope=globalThis,consistency=scope?.PokemonSleepMultiCaptureConsistency,expected={},draft={},coreWriter=productionCoreDraftWriter,fallbackWriter=null}={}){
  if(!consistency||typeof consistency.getState!=='function')return {ok:false,status:'CONSISTENCY_NOT_READY'};
  expected=clone(expected);
  const match=revisionAuthorityMatches(expected,consistency.getState());
  if(!match.ok)return match;
  if(match.group.status==='closed')return {ok:false,status:'GROUP_CLOSED'};
  const sourceMatch=exactSourceAuthorityMatches(expected,match.group);
  if(!sourceMatch.ok)return sourceMatch;
  const formAuthority=scope?.PokemonSleepReviewGroupAuthorityV042718||null;
  const formAuthorityInstalled=Boolean(formAuthority||consistency.review_group_form_authority_version);
  if(!formAuthorityInstalled){
    if(typeof fallbackWriter!=='function')return {ok:false,status:'LEGACY_SAVE_WRITER_UNAVAILABLE'};
    const saved=fallbackWriter(clone(draft),{reason:EXPLICIT_MANUAL_DRAFT_SAVE_REASON});
    return saved?{ok:true,status:'LEGACY_EXPLICIT_SAVE',durability:'SESSION_ONLY',durable_ack:false,group_id:text(expected.group_id),draft:clone(saved?.draft||draft)}:{ok:false,status:'LEGACY_EXPLICIT_SAVE_FAILED'};
  }
  if(typeof coreWriter!=='function')return {ok:false,status:'CORE_DRAFT_WRITER_NOT_READY',load_error:productionCoreWriterLoadError||null};
  if(!formAuthority||typeof formAuthority.close!=='function'||typeof formAuthority.acceptCoreDraft!=='function')return {ok:false,status:'FORM_AUTHORITY_PROMOTION_UNAVAILABLE'};

  const groupId=text(expected.group_id),beforeDraft=clone(match.group.draft||{});
  let writtenDraft=null;
  // The core writer targets the active group. Never compensate into another
  // group, newer revision or independently changed draft after reentrant callbacks.
  const exactCurrent=()=>{
    const current=revisionAuthorityMatches(expected,consistency.getState());
    return current.ok&&exactSourceAuthorityMatches(expected,current.group).ok&&current.group.status!=='closed'?current.group:null;
  };
  const rollback=()=>{
    try{
      const current=exactCurrent();
      if(!current||!writtenDraft||!same(current.draft,writtenDraft))return false;
      const restored=coreWriter(clone(beforeDraft),{reason:'v042742_manual_save_authority_promotion_rollback',captureReceipt:true});
      const rollbackGroup=exactCurrent();
      if(text(restored?.id)!==groupId||!rollbackGroup||!same(rollbackGroup.draft,beforeDraft))return false;
      formAuthority.close(groupId);
      const afterClose=exactCurrent();
      if(!afterClose||!same(afterClose.draft,beforeDraft))return false;
      const record=formAuthority.acceptCoreDraft(groupId,clone(beforeDraft),{reason:'v042742_manual_save_authority_promotion_rollback'});
      const finalGroup=exactCurrent();
      return Boolean(finalGroup&&same(finalGroup.draft,beforeDraft)&&same(record?.draft,beforeDraft));
    }catch{return false;}
  };

  try{
    const saved=coreWriter(clone(draft),{reason:MANUAL_SAVE_AUTHORITY_PROMOTION_REASON,captureReceipt:true});
    if(text(saved?.id)!==groupId)throw new Error('CORE_DRAFT_TARGET_MISMATCH');
    writtenDraft=clone(saved.draft||{});
    const postState=consistency.getState(),postMatch=revisionAuthorityMatches(expected,postState);
    if(!postMatch.ok)throw Object.assign(new Error(postMatch.status),{promotion_status:postMatch.status});
    const postSource=exactSourceAuthorityMatches(expected,postMatch.group);
    if(!postSource.ok)throw Object.assign(new Error(postSource.status),{promotion_status:postSource.status});
    const coreGroup=(postState?.groups||[]).find(row=>text(row?.id)===groupId);
    if(!coreGroup)throw new Error('GROUP_NOT_FOUND_AFTER_CORE_WRITE');
    if(!same(coreGroup.draft,writtenDraft))throw new Error('CORE_DRAFT_CHANGED_AFTER_WRITE');
    formAuthority.close(groupId);
    const afterClose=exactCurrent();
    if(!afterClose||!same(afterClose.draft,writtenDraft))throw new Error('MANUAL_SAVE_AUTHORITY_CHANGED_AFTER_CLOSE');
    const record=formAuthority.acceptCoreDraft(groupId,clone(writtenDraft),{reason:MANUAL_SAVE_AUTHORITY_PROMOTION_REASON});
    const finalGroup=exactCurrent();
    if(!finalGroup||!same(finalGroup.draft,writtenDraft)||!record?.draft||!same(record.draft,writtenDraft))throw new Error('IMMUTABLE_AUTHORITY_PROMOTION_MISMATCH');
    return {ok:true,status:'AUTHORITY_PROMOTED',durability:'SESSION_ONLY',durable_ack:false,group_id:groupId,draft:clone(coreGroup.draft),record:clone(record)};
  }catch(error){
    const rollback_ok=rollback();
    return {ok:false,status:error?.promotion_status||'AUTHORITY_PROMOTION_FAILED',error_code:error?.message||String(error),rollback_ok,reconciliation_required:!rollback_ok};
  }
}

// An uncertain promotion must not be cleared by a UI event or revision change.
// Arm before invoking the writer to cover synchronous reentrant callbacks.
// The hold is per original group and carries the exact attempted receipt.
// No implicit clear API: persisted reload/reconciliation remains a separate Gate.
export function createManualSaveReconciliationGuard(){
  const holds=new Map();
  const getHold=groupId=>{const record=holds.get(text(groupId));return record?clone(record):null;};
  const run=(expected,operation)=>{
    const receipt=clone(expected||{}),id=text(receipt.group_id);
    if(!id)return {ok:false,status:'MISSING_GROUP_ID'};
    if(holds.has(id))return {ok:false,status:'MANUAL_SAVE_RECONCILIATION_REQUIRED',reconciliation_required:true};
    holds.set(id,{...receipt,status:'PROMOTION_IN_FLIGHT'});
    try{
      const result=operation(receipt);
      if(!result||result.reconciliation_required===true){
        holds.set(id,{...receipt,status:'MANUAL_SAVE_RECONCILIATION_REQUIRED'});
        return result||{ok:false,status:'MANUAL_SAVE_RECONCILIATION_REQUIRED',reconciliation_required:true};
      }
      // The actual promotion reports either verified success, successful
      // compensation or pre-write rejection without uncertainty.
      holds.delete(id);
      return result;
    }catch(error){
      holds.set(id,{...receipt,status:'MANUAL_SAVE_RECONCILIATION_REQUIRED'});
      return {ok:false,status:'MANUAL_SAVE_RECONCILIATION_REQUIRED',reconciliation_required:true,error_code:error?.message||String(error)};
    }
  };
  return {getHold,run};
}

export function installExplicitManualDraftSave(scope=globalThis){
  const consistency=scope?.PokemonSleepMultiCaptureConsistency;
  if(!consistency||typeof consistency.getState!=='function'||typeof consistency.replaceActiveDraft!=='function')return false;
  const installed=scope.PokemonSleepManualSaveAuthorityPromotionV042742||scope.PokemonSleepReviewSessionAuthorityV042740||scope.PokemonSleepSingleConfirmationAuthorityV042739||scope.PokemonSleepExplicitManualDraftSaveV042738||scope.PokemonSleepExplicitManualDraftSaveV042737;
  if(installed?.manual_save_authority_promotion_version===MANUAL_SAVE_AUTHORITY_PROMOTION_VERSION)return true;

  const originalReplace=consistency.replaceActiveDraft.bind(consistency),legacyReplace=consistency.replaceActiveDraft;
  consistency.replaceActiveDraft=(draft,{reason='legacy_implicit_snapshot'}={})=>{
    if(reason===EXPLICIT_MANUAL_DRAFT_SAVE_REASON)return originalReplace(draft,{reason});
    trace(scope,'v042738_implicit_draft_write_blocked',{reason,status:'blocked',active_group_id:consistency.getState()?.active_group_id||null});return null;
  };

  const reconciliation=createManualSaveReconciliationGuard();
  const persistManualDraft=(draft,expected)=>reconciliation.run(expected,receipt=>promoteExplicitManualSaveAuthority({scope,consistency,expected:receipt,draft,coreWriter:productionCoreDraftWriter,fallbackWriter:originalReplace}));
  let authority=null,authoritativeDraft=null,lastStatus=null,lastDriftSignature='',projectionSequence=0;
  const touched=new Set();
  const root=()=>scope.document?.getElementById?.('analysisConfirmationWorkbench')||null;
  const confirmation=()=>root()?.querySelector?.('.analysis-confirmation')||null;
  const statusNode=()=>root()?.querySelector?.('#manualDraftStatusV042738')||null;
  const setStatus=(message,kind='')=>{lastStatus={message,kind};const node=statusNode();if(node){node.className=`notice${kind?` ${kind}`:''}`;node.textContent=message;}};
  const findGroup=(groupId,state=consistency.getState())=>(state?.groups||[]).find(row=>text(row?.id)===text(groupId))||null;
  const repairDraft=(detail={})=>{
    const state=consistency.getState(),group=findGroup(detail.group_id,state),base=detail?.draft?clone(detail.draft):clone(group?.draft||{});
    if(!group||typeof consistency.normalizeRevision!=='function')return base;
    const repaired=repairPartialCollectionsFromRevisions(group.revisions||[],consistency.normalizeRevision,base);
    const count=repaired.v042740_partial_collection_conflicts?.length||0;
    if(count)trace(scope,'v042740_partial_collection_conflicts_retained',{group_id:group.id,conflict_count:count,status:'review_required'});
    return repaired;
  };
  const currentClassification=()=>{const currentRoot=root();if(!currentRoot||!authoritativeDraft)return {clean:true,manual_dirty:false,unauthorized_drift:false,manual_keys:[],unauthorized_keys:[]};const snapshots=snapshotForm(currentRoot,authoritativeDraft);return classifyFormSnapshot({...snapshots,touched_keys:[...touched]});};
  const traceSystemDrift=state=>{if(!state.unauthorized_drift)return;const signature=state.unauthorized_keys.join('|');if(signature===lastDriftSignature)return;lastDriftSignature=signature;trace(scope,'v042738_system_dom_drift_isolated',{group_id:authority?.group_id||null,fields:state.unauthorized_keys,status:'isolated',write_authority:false,navigation_blocked:false});};
  const refreshDirtyStatus=()=>{const state=currentClassification();if(reconciliation.getHold(authority?.group_id)){setStatus('人工儲存結果未確認：本群組暫停儲存及確認處置；重新選取或還原表單不會解除。','error');return state;}if(state.manual_dirty){setStatus('有尚未儲存的人工修改。請先儲存或還原，才能切換寶可夢或確認處置。','pending');return state;}traceSystemDrift(state);if(!lastStatus||['pending','error'].includes(lastStatus.kind))setStatus(state.unauthorized_drift?'目前沒有尚未儲存的人工修改；系統顯示差異不具寫入權，切換時會直接丟棄。':'目前沒有尚未儲存的人工修改。','');return state;};
  const mount=()=>{const area=confirmation();if(!area)return false;let panel=area.querySelector('#manualDraftAuthorityV042738');if(!panel){panel=scope.document.createElement('section');panel.id='manualDraftAuthorityV042738';panel.className='notice';panel.innerHTML='<strong>人工修改 Authority</strong><br><span>切換寶可夢不會自動保存表單。只有按「儲存人工修改」才會更新本次工作階段草稿（尚未驗證重新載入後仍保留）。</span><div class="buttons"><button type="button" id="saveManualAnalysisDraftV042738">儲存人工修改</button><button type="button" id="revertManualAnalysisDraftV042738" class="secondary">還原目前草稿</button></div><div id="manualDraftStatusV042738" class="notice"></div>';const nav=area.querySelector('.analysis-review-navigation');(nav||area.querySelector('header'))?.insertAdjacentElement('afterend',panel);panel.querySelector('#saveManualAnalysisDraftV042738').onclick=saveManual;panel.querySelector('#revertManualAnalysisDraftV042738').onclick=()=>revertManual('user_revert');}if(lastStatus)setStatus(lastStatus.message,lastStatus.kind);else refreshDirtyStatus();return true;};
  const acceptDetail=(detail={},reason='selected')=>{if(isLegacyCorrectedConfirmationEvent(detail))return false;authority=revisionAuthorityFromDetail(detail);authoritativeDraft=repairDraft(detail);touched.clear();lastStatus=null;lastDriftSignature='';mount();refreshDirtyStatus();trace(scope,'v042738_manual_authority_refreshed',{reason,group_id:authority.group_id,analysis_id:authority.analysis_id,revision_no:authority.revision_no,status:'completed',partial_merge:true});return true;};
  const scheduleAuthoritativeRender=(detail={},reason='core_event')=>{const expected=revisionAuthorityFromDetail(detail),token=++projectionSequence;if(!expected.group_id||!expected.analysis_id||expected.revision_no==null)return token;queueMicrotask(()=>{if(token!==projectionSequence)return;const match=revisionAuthorityMatches(expected,consistency.getState());if(!match.ok||text(authority?.group_id)!==text(expected.group_id)){trace(scope,'v042739_authoritative_render_skipped',{reason,status:'blocked',match_status:match.status||null,expected_group_id:expected.group_id,active_group_id:consistency.getState()?.active_group_id||null});return;}const projected=projectAuthoritativeForm(root(),authoritativeDraft||{});trace(scope,'v042739_authoritative_render_committed',{reason,status:'completed',group_id:expected.group_id,analysis_id:expected.analysis_id,revision_no:expected.revision_no,field_count:projected.length,fields:projected,legacy_dom_writer_count:0,single_confirmation_authority:true});refreshDirtyStatus();});return token;};
  function revertManual(reason='manual_revert'){if(!authority?.group_id)return false;touched.clear();lastDriftSignature='';lastStatus={message:'已還原為目前群組的已儲存草稿。',kind:'success'};consistency.selectGroup?.(authority.group_id,{reason:`${reason}_v042738`});trace(scope,'v042738_manual_draft_reverted',{group_id:authority.group_id,reason,status:'completed'});return true;}
  function saveManual(){
    const currentRoot=root();if(!currentRoot||!authority)return {ok:false,status:'NO_ACTIVE_CONFIRMATION'};
    const expected=clone(authority);if(reconciliation.getHold(expected.group_id)){refreshDirtyStatus();return {ok:false,status:'MANUAL_SAVE_RECONCILIATION_REQUIRED',reconciliation_required:true};}
    const classification=currentClassification();if(!classification.manual_dirty){traceSystemDrift(classification);setStatus(classification.unauthorized_drift?'沒有需要儲存的人工修改；系統顯示差異不會寫回草稿。':'沒有需要儲存的人工修改。','');return {ok:true,status:'NO_MANUAL_CHANGES',discarded_system_drift:classification.unauthorized_keys};}
    let match=revisionAuthorityMatches(expected,consistency.getState());if(!match.ok&&match.status==='GROUP_MISMATCH')match=rebindVisibleAuthorityForSave(consistency,expected);
    if(!match.ok){setStatus(`儲存已阻擋：${match.status}。分析 revision 已改變，請重新覆核。`,'error');trace(scope,'v042738_manual_draft_save_blocked',{...match,status:'blocked'});return match;}
    const patched=applyManualPatch(match.group.draft,currentRoot,classification.manual_keys),persisted=persistManualDraft(patched,expected);
    if(!persisted.ok){if(text(authority?.group_id)===text(expected.group_id))setStatus(persisted.reconciliation_required?`儲存未完成：${persisted.status}。原群組可能已部分變更，請重新覆核，不要直接重試。`:`儲存已阻擋：${persisted.status}。Authority Promotion 未完成，請重新覆核。`,'error');trace(scope,'v042742_manual_save_authority_promotion_blocked',{...persisted,group_id:expected.group_id,analysis_id:expected.analysis_id,revision_no:expected.revision_no,status:'blocked'});return persisted;}
    authoritativeDraft=clone(persisted.draft||patched);touched.clear();lastDriftSignature='';lastStatus={message:'人工修改已更新本次工作階段草稿；尚未確認持久化，請勿將此結果視為資料庫保存完成。',kind:'success'};consistency.selectGroup?.(authority.group_id,{reason:EXPLICIT_MANUAL_DRAFT_SAVE_REASON});trace(scope,'v042742_manual_save_authority_promoted',{group_id:authority.group_id,analysis_id:authority.analysis_id,revision_no:authority.revision_no,promotion_status:persisted.status,status:'completed'});trace(scope,'v042738_manual_draft_saved',{group_id:authority.group_id,analysis_id:authority.analysis_id,revision_no:authority.revision_no,field_count:classification.manual_keys.length,fields:classification.manual_keys,discarded_system_drift:classification.unauthorized_keys,status:'completed'});return {ok:true,status:'SAVED',durability:'SESSION_ONLY',durable_ack:false,promotion_status:persisted.status,manual_keys:classification.manual_keys,discarded_system_drift:classification.unauthorized_keys};
  }

  const guardAction=event=>{const id=event?.target?.id;if(!['previousAnalysisGroup','nextAnalysisGroup','applyConfirmedAnalysis'].includes(id))return;if(id==='applyConfirmedAnalysis'&&reconciliation.getHold(authority?.group_id)){event.preventDefault?.();event.stopImmediatePropagation?.();event.stopPropagation?.();refreshDirtyStatus();return;}const classification=currentClassification(),policy=confirmationActionPolicy({action:id,classification});if(!policy.allowed){event.preventDefault?.();event.stopImmediatePropagation?.();event.stopPropagation?.();setStatus('操作已阻擋：請先「儲存人工修改」或「還原目前草稿」。','pending');trace(scope,'v042738_confirmation_action_blocked',{action:id,group_id:authority?.group_id||null,manual_dirty:true,system_drift:classification.unauthorized_drift,status:'blocked'});return;}if(policy.discard_system_drift){traceSystemDrift(classification);if(policy.prepare_authoritative_apply){const projected=projectAuthoritativeForm(root(),authoritativeDraft||{});trace(scope,'v042738_authoritative_apply_projection',{group_id:authority?.group_id||null,field_count:projected.length,fields:projected,status:'completed'});}else trace(scope,'v042738_navigation_system_drift_discarded',{action:id,group_id:authority?.group_id||null,fields:classification.unauthorized_keys,status:'completed'});}};
  const markTouched=event=>{const currentRoot=root();if(!currentRoot||!currentRoot.contains?.(event.target))return;if(event.isTrusted===false)return;const key=nodeKey(event.target);if(!key)return;touched.add(key);refreshDirtyStatus();};
  const suppressLegacyCorrectedEvent=event=>{if(!isLegacyCorrectedConfirmationEvent(event?.detail||{}))return;event.preventDefault?.();event.stopImmediatePropagation?.();event.stopPropagation?.();trace(scope,'v042739_legacy_corrected_event_suppressed',{status:'blocked',group_id:event?.detail?.group_id||null,event_type:event?.type||null,legacy_source:'v042718_form_authority_corrected',single_confirmation_authority:true});};
  const preserveReviewFocusOnRevision=()=>{const before=consistency.getState()?.active_group_id||null;if(!before)return;queueMicrotask(()=>{const state=consistency.getState(),after=state?.active_group_id||null;if(!shouldRestoreReviewFocus(before,after,state))return;consistency.selectGroup?.(before,{reason:'v042740_background_revision_preserve_review_focus'});trace(scope,'v042740_background_revision_focus_restored',{status:'completed',preserved_group_id:before,background_group_id:after});});};

  if(scope.document){
    scope.addEventListener?.('pokemon-sleep:analysis-revision-saved',preserveReviewFocusOnRevision,true);
    scope.addEventListener?.('pokemon-sleep:analysis-confirmation-group-selected',suppressLegacyCorrectedEvent,true);
    scope.addEventListener?.('pokemon-sleep:analysis-confirmation-merged',suppressLegacyCorrectedEvent,true);
    scope.addEventListener?.('pokemon-sleep:analysis-confirmation-group-selected',event=>{const detail=event.detail||{};if(isLegacyCorrectedConfirmationEvent(detail))return;if(acceptDetail(detail,'group_selected'))scheduleAuthoritativeRender(detail,'group_selected');});
    scope.addEventListener?.('pokemon-sleep:analysis-confirmation-merged',event=>{const detail=event.detail||{};if(isLegacyCorrectedConfirmationEvent(detail))return;if(authority?.group_id&&text(detail.group_id)!==text(authority.group_id))return;const hadDirty=currentClassification().manual_dirty;if(acceptDetail(detail,'revision_merged'))scheduleAuthoritativeRender(detail,'revision_merged');if(hadDirty)setStatus('分析 revision 已更新；先前未儲存的人工修改沒有寫回，請重新覆核。','pending');});
    scope.document.addEventListener('input',markTouched,true);scope.document.addEventListener('change',markTouched,true);scope.document.addEventListener('click',guardAction,true);setTimeout(mount,0);
  }

  const api={getReconciliationHold:groupId=>reconciliation.getHold(groupId),version:EXPLICIT_MANUAL_DRAFT_SAVE_VERSION,single_confirmation_authority_version:SINGLE_CONFIRMATION_AUTHORITY_VERSION,review_session_authority_version:REVIEW_SESSION_AUTHORITY_VERSION,date_control_projection_version:DATE_CONTROL_PROJECTION_VERSION,manual_save_authority_promotion_version:MANUAL_SAVE_AUTHORITY_PROMOTION_VERSION,
    saveManualDraft:(draft,expected)=>{if(reconciliation.getHold(expected?.group_id))return {ok:false,status:'MANUAL_SAVE_RECONCILIATION_REQUIRED',reconciliation_required:true};const match=revisionAuthorityMatches(expected,consistency.getState());if(!match.ok){trace(scope,'v042738_manual_api_save_blocked',{...match,status:'blocked'});return match;}const persisted=persistManualDraft(clone(draft),expected);if(!persisted.ok){trace(scope,'v042742_manual_api_save_promotion_blocked',{...persisted,status:'blocked'});return persisted;}trace(scope,'v042742_manual_api_save_promoted',{group_id:expected.group_id,promotion_status:persisted.status,status:'completed'});return {ok:true,status:'SAVED',durability:'SESSION_ONLY',durable_ack:false,promotion_status:persisted.status,group_id:expected.group_id};},
    getState:()=>({reconciliation_hold:reconciliation.getHold(authority?.group_id),authority:clone(authority),touched_keys:[...touched],classification:currentClassification(),last_status:clone(lastStatus),projection_sequence:projectionSequence,core_writer_ready:typeof productionCoreDraftWriter==='function',core_writer_load_error:productionCoreWriterLoadError}),refresh:()=>{mount();return refreshDirtyStatus();},legacy_replace_reference:legacyReplace};
  scope.PokemonSleepExplicitManualDraftSaveV042737=api;scope.PokemonSleepExplicitManualDraftSaveV042738=api;scope.PokemonSleepSingleConfirmationAuthorityV042739=api;scope.PokemonSleepReviewSessionAuthorityV042740=api;scope.PokemonSleepManualSaveAuthorityPromotionV042742=api;
  trace(scope,'v042742_manual_save_authority_promotion_ready',{status:'completed',core_writer_async_binding:true,strict_source_revision_authority:true,core_and_immutable_promotion:true,rollback_on_promotion_failure:true});trace(scope,'v042740_review_session_authority_ready',{status:'completed',implicit_navigation_write_disabled:true,explicit_save_only:true,revision_cas:true,visible_authority_rebind:true,background_revision_focus_preserved:true,partial_collection_merge:true,system_drift_navigation_blocked:false,authoritative_apply_projection:true,legacy_corrected_event_suppressed:true,legacy_manual_overlay_shadow_only:true,first_render_projector_shadow_only:true,single_confirmation_authority:true,date_control_projection:'ISO_DISPLAY_ONLY',manual_save_authority_promotion:true});return true;
}

if(typeof globalThis!=='undefined'&&typeof globalThis.document!=='undefined')installExplicitManualDraftSave(globalThis);