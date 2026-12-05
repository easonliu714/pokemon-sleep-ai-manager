// G265: live public-default read-only and atomic explicit override source contract.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
function runContract(source,workbench,check){
 const slice=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i+a.length);check(i>=0&&j>i,'missing '+a);return s.slice(i,j).replace(/^export /gm,'')};
 const helpers=slice(source,'const text=','const clone=')+slice(source,'function requirementFieldsFrom(','export function getPersistedPlayerEvolutionOverride(')+slice(source,'export function captureAppliedEvolutionOverride(','\nfunction installPlayerEvolutionOverrideUi(');
 const originalRead=slice(source,'function readOverrideRow(','function requirementFieldsFrom(');
 const scenarios=[];
 const probe=({exists=false,before=null,failRead=false,failHistory=false,state=null}={})=>{
   const writes=[],groupOverrideState=new Map(state?[['group',state]]:[]);
   const env={PLAYER_OVERRIDE:'PLAYER_OVERRIDE',PUBLIC_MASTER:'PUBLIC_MASTER',CUSTOM_REQUIREMENTS:'CUSTOM_REQUIREMENTS',CANNOT_EVOLVE:'CANNOT_EVOLVE',PLAYER_EVOLUTION_OVERRIDE_TABLE_SQL:'CREATE TABLE IF NOT EXISTS pokemon_evolution_override',groupOverrideState,nowIso:()=> 'fixture-time',dbRows:(sql)=>{if(failRead)throw Error('READ_FAILED');return sql.includes('sqlite_master')?(exists?[{name:'pokemon_evolution_override'}]:[]):before?[before]:[]},run:(sql,params)=>{writes.push({sql,params});if(failHistory&&sql.includes('INSERT INTO pokemon_history'))throw Error('HISTORY_FAILED')}};
   const api=new Function(...Object.keys(env),helpers+originalRead+'\nreturn {captureAppliedEvolutionOverride,writeAppliedEvolutionOverride,readOverrideRow};')(...Object.values(env));
   return {api,writes,state};
 };
 for(const exists of [false,true]){
   const p=probe({exists,state:{evolution_authority_mode:'PUBLIC_MASTER'}});
   check(p.api.readOverrideRow('synthetic')===null,'public read');
   check(p.api.writeAppliedEvolutionOverride({intent:p.api.captureAppliedEvolutionOverride('group'),pokemonId:'synthetic',analysisId:'fixture'})==='PUBLIC_NOOP','public no-op');
   check(p.writes.length===0,'no DDL/SQL on public default');
   scenarios.push('PUBLIC_NOOP_'+exists);
 }
 const state={evolution_authority_mode:'PLAYER_OVERRIDE',evolution_override_status:'CUSTOM_REQUIREMENTS',custom_requirements:{evolution_level_required:23},evolution_override_reason:'fixture'};
 const p=probe({state});
 const intent=p.api.captureAppliedEvolutionOverride('group',{evolution_authority_mode:'PLAYER_OVERRIDE'});
 state.custom_requirements.evolution_level_required=99;
 check(Object.isFrozen(intent)&&intent.evolution_level_required===23,'frozen original intent');
 check(p.api.writeAppliedEvolutionOverride({intent,pokemonId:'synthetic',analysisId:'fixture'})==='CUSTOM_REQUIREMENTS','custom result');
 check(p.writes.length===4&&p.writes[0].sql.startsWith('CREATE TABLE')&&p.writes[1].params[5]===23&&p.writes[2].params[0]===23&&p.writes[3].params[2]==='player_evolution_override_applied','one transactional DDL/upsert/row/history sequence');
 scenarios.push('CUSTOM_FROZEN');
 const c=probe({exists:true,before:{pokemon_id:'synthetic'},state:{evolution_authority_mode:'PUBLIC_MASTER'}});
 check(c.api.writeAppliedEvolutionOverride({intent:c.api.captureAppliedEvolutionOverride('group'),pokemonId:'synthetic',analysisId:'fixture'})==='CLEARED'&&c.writes.length===2&&c.writes[0].sql.startsWith('DELETE'),'explicit clear');
 scenarios.push('CLEAR');
 const n=probe({exists:true,state:{evolution_authority_mode:'PLAYER_OVERRIDE',evolution_override_status:'CANNOT_EVOLVE'}});
 check(n.api.writeAppliedEvolutionOverride({intent:n.api.captureAppliedEvolutionOverride('group'),pokemonId:'synthetic',analysisId:'fixture'})==='CANNOT_EVOLVE'&&n.writes[1].params.slice(0,5).every(v=>v===null),'cannot evolve null requirements');
 scenarios.push('CANNOT_EVOLVE');
 for(const cfg of [{failRead:true},{failHistory:true}]){
   const q=probe({...cfg,state});
   let error=null;try{q.api.writeAppliedEvolutionOverride({intent:q.api.captureAppliedEvolutionOverride('group'),pokemonId:'synthetic',analysisId:'fixture'})}catch(e){error=e}
   check(error?.message===(cfg.failRead?'READ_FAILED':'HISTORY_FAILED'),'propagate failure to caller');
   if(cfg.failRead)check(q.writes.length===0,'read error zero SQL');
   scenarios.push(cfg.failRead?'READ_FAIL_CLOSED':'HISTORY_PROPAGATED');
 }
 const missing=probe();let denied=false;try{missing.api.captureAppliedEvolutionOverride('group',{evolution_authority_mode:'PLAYER_OVERRIDE'})}catch(e){denied=e.message==='EVOLUTION_OVERRIDE_INTENT_NOT_READY'}check(denied,'missing explicit intent HOLD');scenarios.push('MISSING_INTENT');
 check(!/addEventListener\('pokemon-sleep:analysis-confirmed-applied'/.test(source),'no post-ACK SQL event consumer');
 const apply=slice(workbench,'async function applyConfirmed(','\nfunction activateGroup(');
 const ordered=['captureAppliedEvolutionOverride(groupId,draft)','withPrimarySqliteMutationLock(async lease=>','await snapshot(','begin();begun=true;','writeAppliedEvolutionOverride({intent:evolutionIntent','return {mode,pokemonId,evolutionOutcome}','persist({primaryMutationLease:lease})','pokemon-sleep:analysis-confirmed-applied'].map(k=>apply.indexOf(k));
 check(ordered.every((v,i)=>v>=0&&(!i||v>ordered[i-1])),'frozen/native transaction/ACK/notification order');
 check(!/\b(?:persist|snapshot|begin|commit|rollback)\s*\(/.test(slice(source,'export function writeAppliedEvolutionOverride(','\nfunction installPlayerEvolutionOverrideUi(')),'override helper owns no transaction or ACK');
 scenarios.push('CALL_CHAIN_ORDER');
 return scenarios;
}
const source=readFileSync(new URL('../assets/js/analysis-confirmation-evolution-authority.js',import.meta.url),'utf8');
const workbench=readFileSync(new URL('../assets/js/analysis-confirmation-workbench.js',import.meta.url),'utf8');
const result=runContract(source,workbench,(v,m)=>assert.ok(v,m));
for(const scenario of result)console.log('PASS G265_EVOLUTION_ATOMIC_'+scenario);
