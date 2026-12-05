// G265: actual source-bound default evolution lookup and terminal event are read-only.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
async function probe(source,guardSource,{tableExists=false}={}){
 const check=(v,m)=>{if(!v)throw Error(m)};
 const slice=(start,end)=>{let a=source.indexOf(start),b=source.indexOf(end,a+start.length);check(a>=0&&b>a,"missing "+start);return source.slice(a,b)};
 const init=slice("function ensurePlayerOverrideTable(){","function requirementFieldsFrom(");
 const writer=slice("async function persistAppliedOverride(","\nfunction installPlayerEvolutionOverrideUi(");
 const gf=new Function(guardSource.replace(/^export /gm,"")+"\nreturn {beginSqliteBarePersistWindow,getSqliteDirectWriteGuardStatus,assertSqliteDirectWriteAllowed};");
 const guard=gf();let writes=0,persists=0,snapshots=0,table=tableExists,release;
 const pending=new Promise(ok=>{release=ok});
 const deps={text:v=>String(v??"").trim(),run:sql=>{guard.assertSqliteDirectWriteAllowed();writes++;if(sql.includes("CREATE TABLE"))table=true},dbRows:sql=>sql.includes("sqlite_master")?(table?[{name:"pokemon_evolution_override"}]:[]):[],persist:()=>{persists++;const close=guard.beginSqliteBarePersistWindow();return pending.finally(close)},snapshot:()=>{snapshots++;throw Error("unexpected snapshot")},PLAYER_EVOLUTION_OVERRIDE_TABLE_SQL:"CREATE TABLE IF NOT EXISTS pokemon_evolution_override",PLAYER_OVERRIDE:"PLAYER_OVERRIDE",groupOverrideState:new Map([["group",{evolution_authority_mode:"PUBLIC_MASTER"}]])};
 const api=new Function(...Object.keys(deps),"let overrideTableReady=false;\n"+init+writer+"\nreturn {readOverrideRow,persistAppliedOverride};")(...Object.values(deps));
 const read=api.readOverrideRow("synthetic");await api.persistAppliedOverride({detail:{group_id:"group",pokemon_id:"synthetic",analysis_id:"test"}});
 const observed={read,writes,persists,snapshots,guard:guard.getSqliteDirectWriteGuardStatus()};
 release();await pending;await Promise.resolve();return observed;
}
const guard=readFileSync(new URL('../assets/js/sqlite-direct-write-window-guard.js',import.meta.url),'utf8');
const source=readFileSync(new URL('../assets/js/analysis-confirmation-evolution-authority.js',import.meta.url),'utf8');
for(const tableExists of [false,true]){
 const result=await probe(source,guard,{tableExists});
 assert.equal(result.read,null);assert.equal(result.writes,0);assert.equal(result.persists,0);assert.equal(result.snapshots,0);assert.equal(result.guard.status,'READY');
 console.log('PASS G265_EVOLUTION_PUBLIC_NOOP_READ_ONLY_NO_DDL_NO_PERSIST',JSON.stringify({tableExists,...result}));
}
