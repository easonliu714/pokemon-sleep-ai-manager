// G265 synthetic source-bound await isolation; not native Chromium evidence.
import { readFileSync } from 'node:fs';
async function runProbe(source){
 const check=(x,m)=>{if(!x)throw Error(m)};
 const marker="export async function refreshPublicEventMaster(";
 check(source.includes(marker),"source function absent");
 const fn=source.slice(source.indexOf(marker)).replace("export async function","async function");
 const names=["manifest","payload","sha","lock","ack"];
 const results=[];
 for(const scenario of [...names.map(stage=>({stage,reject:false})),{stage:"lock",reject:true},{stage:"ack",reject:true}]){
  const trace=[];let release,deny;const pending=new Promise((ok,no)=>{release=ok;deny=no});
  const wait=(name,value)=>{trace.push(name+":begin");return (scenario.stage===name?pending.then(()=>value):Promise.resolve(value)).then(v=>{trace.push(name+":end");return v})};
  const manifest={master_version:"new",payload_sha256:"a".repeat(64),payload_path:"payload"};
  const payload={master_version:"new",events:[]};
  const deps={DEFAULT_PUBLIC_EVENT_MANIFEST_URL:"manifest",isDatabaseReady:()=>true,isRescueReadonly:()=>false,cachedVersion:()=>"old",schedulePublicEventBoundary:()=>null,fetchText:(_f,url)=>wait(url==="manifest"?"manifest":"payload",JSON.stringify(url==="manifest"?manifest:payload)),networkFreshUrl:x=>x,validatePublicEventManifest:x=>x,clean:x=>String(x??""),settingValue:()=>null,PUBLIC_EVENT_MASTER_SHA_SETTINGS_KEY:"sha",resolveUrl:x=>x,sha256Hex:()=>wait("sha",manifest.payload_sha256),validatePublicEventPayload:x=>x,beginSqliteExclusiveWriteWindow:()=>{trace.push("window:open");return ({uncertainOutcome})=>trace.push("window:close:"+uncertainOutcome)},withPrimarySqliteMutationLock:async f=>{await wait("lock");await f("lease")},withSqliteCoordinatedMutation:f=>f(),begin:()=>trace.push("sql:begin"),replaceCachedPayload:()=>trace.push("sql:replace"),commit:()=>trace.push("sql:commit"),rollback:()=>trace.push("sql:rollback"),persist:({primaryMutationLease})=>{check(primaryMutationLease==="lease","incorrect lease");return wait("ack")},integrityCheck:()=>({integrity_check:"ok"}),resolveCachedPublicEventProjection:()=>null,dispatchMasterEvent:(t)=>trace.push(t),loadCachedPublicEventPayload:()=>null,resolvePublicEventProjection:()=>null};
  const refresh=new Function(...Object.keys(deps),fn+"\nreturn refreshPublicEventMaster;")(...Object.values(deps));
  let settled=false; const operation=refresh({fetchImpl:()=>{}}).then(v=>{settled=true;return v});
  for(let i=0;i<100&&!trace.includes(scenario.stage+":begin");i++)await Promise.resolve();
  check(trace.includes(scenario.stage+":begin"),"did not reach "+scenario.stage);
  for(let i=0;i<20;i++)await Promise.resolve();
  check(!settled,"false completion "+scenario.stage);
  check(!trace.some(x=>x.startsWith("window:close")),"early release "+scenario.stage);
  check(!trace.includes("pokemon-sleep:public-event-master-updated"),"false update");
  if(scenario.stage!=="ack")check(!trace.includes("sql:begin"),"premature SQL "+scenario.stage);
  else check(trace.includes("sql:commit"),"missing SQL commit before ACK");
  if(scenario.reject)deny(Error("INJECTED_"+scenario.stage));else release();
  const result=await operation;
  check(result.status===(scenario.reject?"NO_VERIFIED_CACHE":"UPDATED"),"unexpected status "+result.status);
  check(trace.includes("window:close:"+scenario.reject),"bad window outcome");
  if(scenario.reject&&scenario.stage==="lock")check(!trace.includes("sql:begin"),"SQL on denied lock");
  if(scenario.reject)check(!trace.includes("pokemon-sleep:public-event-master-updated"),"update on rejection");
  results.push(scenario.stage+(scenario.reject?":reject":":pending-release")+" PASS");
 }
 return results;
}
const source=readFileSync(new URL('../assets/js/public-event-master-store.js',import.meta.url),'utf8');
for(const result of await runProbe(source)) console.log('G265_STORE_AWAIT_ISOLATION '+result);
