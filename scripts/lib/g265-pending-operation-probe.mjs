// Bounded observation only. Never resolve/reject or retry the primary operation.
// Keep the original deadline and SQL result as the sole acceptance authority.
export async function observePendingOperation(operation,{probe,emit,delayMs=5000,probeMs=3000,setTimer=setTimeout,clearTimer=clearTimeout}){
  let settled=false,started=false,timer,probeTimer;
  const report=(event,detail={})=>{try{emit(event,detail);}catch{}};
  timer=setTimer(()=>{
    if(settled)return;
    started=true;report('WATCHDOG_BEGIN');
    // Independent protocol probe only; a responsive probe cannot make a
    // hung operation pass. A deadline is diagnostic, never a retry.
    probeTimer=setTimer(()=>report('PROBE_DEADLINE'),probeMs);
    Promise.resolve().then(probe).then(
      value=>report('PROBE_ACK',{value}),
      error=>report('PROBE_ERROR',{message:String(error?.message??error)})
    ).finally(()=>clearTimer(probeTimer));
  },delayMs);
  try{return await operation();}
  finally{
    settled=true;clearTimer(timer);
    if(started)report('PRIMARY_SETTLED_AFTER_WATCHDOG');
  }
}

// Required fixture operation deadline, separate from observation. A deadline
// rejects only; it never returns probe evidence or retries the primary action.
// The owning fixture must abandon the disposable browser on timeout.
export async function requireOperationDeadline(operation,{phase,limitMs,onDeadline=()=>{},setTimer=setTimeout,clearTimer=clearTimeout}){
  if(!Number.isFinite(limitMs)||limitMs<=0)throw new RangeError('G265_REQUIRED_OPERATION_INVALID_LIMIT');
  let timer;
  try{
    return await Promise.race([
      Promise.resolve().then(operation),
      new Promise((_,reject)=>{
        timer=setTimer(()=>{
          const error=Object.assign(new Error('G265_REQUIRED_OPERATION_DEADLINE:'+phase),{code:'G265_REQUIRED_OPERATION_DEADLINE',phase});
          try{onDeadline(error);}catch{}
          reject(error);
        },limitMs);
      })
    ]);
  }finally{clearTimer(timer);}
}

// Initial read-only fixture observations: complete each original contender
// loaded read before dispatching to the separate durable oracle. Each read
// happens once; failure aborts the batch and no receipt is substituted.
export async function observeLoadedBeforeDurable(pages,{readLoaded,readDurable}){
  const loaded=[];
  for(const page of pages)loaded.push(await readLoaded(page));
  const result=[];
  for(const receipt of loaded)result.push(await readDurable(receipt));
  return result;
}
