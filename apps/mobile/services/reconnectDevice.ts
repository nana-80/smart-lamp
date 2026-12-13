import { StateReconciler } from '../../../packages/api-client/state-stream';
import type { DeviceState } from '../../../packages/api-client';

type Control = { client:{ getState():Promise<DeviceState> }; subscribe(onState:(s:DeviceState)=>void,onDisconnect:()=>void):Promise<()=>void> };
type Callbacks = { status(value:'connecting'|'reconnecting'|'online'|'unavailable'):void; snapshot(state:DeviceState,acceptNewBoot:boolean):Promise<unknown> };
/** Reconnect with bounded exponential backoff and an authenticated snapshot on every session. */
export function watchDevice(control:Control, callbacks:Callbacks, schedule=(fn:()=>void,ms:number)=>setTimeout(fn,ms), cancel=(id:ReturnType<typeof setTimeout>)=>clearTimeout(id)) {
  let stopped=false, generation=0, failures=0, timer:ReturnType<typeof setTimeout>|undefined, close:(()=>void)|undefined;
  let healthTimer:ReturnType<typeof setInterval>|undefined;
  const reconciler=new StateReconciler();
  const retry=() => {
    if(stopped || timer!==undefined) return;
    generation++; reconciler.disconnected(); if(healthTimer) clearInterval(healthTimer); healthTimer=undefined; close?.(); close=undefined; callbacks.status('unavailable');
    const delay=Math.min(30000,1000*2**Math.min(failures++,5));
    timer=schedule(()=>{timer=undefined;void connect();},delay);
  };
  const connect=async () => {
    const current=++generation; callbacks.status(failures?'unavailable':'connecting');
    try {
      const snapshot=await control.client.getState(); if(stopped || current!==generation) return;
      if(!reconciler.acceptSnapshot(snapshot)) throw new Error('Invalid snapshot');
      await callbacks.snapshot(snapshot,true); if(stopped || current!==generation) return;
      callbacks.status('online');
      // Mark the accepted snapshot fresh after the registry becomes online.
      await callbacks.snapshot(snapshot,false); if(stopped || current!==generation) return;
      const unsubscribe=await control.subscribe(next=>{
        if(stopped || current!==generation) return;
        const result=reconciler.receive({type:'state',state:next});
        if(result==='resync') { retry(); return; }
        failures=0;
        if(result==='applied') void callbacks.snapshot(next,false).catch(retry);
      },()=>{if(current===generation) retry();});
      if(stopped || current!==generation) unsubscribe(); else close=unsubscribe;
      if (!stopped && current===generation) healthTimer=setInterval(() => {
        let deadline:ReturnType<typeof setTimeout>;
        const timeout=new Promise<never>((_,reject)=>{deadline=setTimeout(()=>reject(new Error('Health check timed out')),3000);});
        void Promise.race([control.client.getState(),timeout]).catch(()=>{if(!stopped && current===generation) retry();})
          .finally(()=>clearTimeout(deadline));
      },5000);
    } catch { if(!stopped && current===generation) retry(); }
  };
  void connect();
  return () => { stopped=true; generation++; if(timer!==undefined) cancel(timer); if(healthTimer) clearInterval(healthTimer); close?.(); callbacks.status('unavailable'); };
}
