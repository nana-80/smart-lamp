import { StateReconciler } from '../../../packages/api-client/state-stream';
import type { DeviceState } from '../../../packages/api-client';

type Control = { client:{ getState():Promise<DeviceState> }; subscribe(onState:(s:DeviceState)=>void,onDisconnect:()=>void):Promise<()=>void> };
type Callbacks = {
  status(value:'connecting'|'reconnecting'|'online'|'unavailable'):void;
  snapshot(state:DeviceState,acceptNewBoot:boolean):Promise<unknown>;
  visibility?:Visibility;
};
type Visibility = {
  isActive(): boolean;
  subscribe(listener: () => void): () => void;
};
/** Reconnect with bounded exponential backoff and an authenticated snapshot on every session. */
export function watchDevice(control:Control, callbacks:Callbacks, schedule=(fn:()=>void,ms:number)=>setTimeout(fn,ms), cancel=(id:ReturnType<typeof setTimeout>)=>clearTimeout(id), random=Math.random) {
  let stopped=false, generation=0, failures=0, timer:ReturnType<typeof setTimeout>|undefined, close:(()=>void)|undefined;
  let healthTimer:ReturnType<typeof setInterval>|undefined;
  const {visibility}=callbacks;
  let active=visibility?.isActive() ?? true;
  let visibilityRevision=0;
  let connecting=false;
  const reconciler=new StateReconciler();
  const retry=(reason = 'transport') => {
    if(stopped || timer!==undefined) return;
    console.info('[EuphoriaConnection]', 'retry', reason, 'attempt', failures+1);
    generation++; reconciler.disconnected(); if(healthTimer) clearInterval(healthTimer); healthTimer=undefined; close?.(); close=undefined; callbacks.status('unavailable');
    const base=Math.min(30000,1000*2**Math.min(failures++,5));
    const delay=Math.round(base*(0.8+random()*0.2));
    timer=schedule(()=>{timer=undefined;void connect();},delay);
  };
  const connect=async () => {
    const current=++generation; callbacks.status(failures?'unavailable':'connecting');
    connecting=true;
    try {
      const snapshot=await control.client.getState(); if(stopped || current!==generation) return;
      if(!reconciler.acceptSnapshot(snapshot)) throw new Error('Invalid snapshot');
      await callbacks.snapshot(snapshot,true); if(stopped || current!==generation) return;
      let resyncing = false;
      let latestDuringResync: DeviceState | undefined;
      const resync = async () => {
        resyncing = true;
        try {
          const fresh = await control.client.getState();
          if (stopped || current !== generation) return;
          const latest = latestDuringResync;
          if (latest && latest.bootId !== fresh.bootId) {
            throw new Error('Device boot changed during resync');
          }
          // Stream messages contain complete state. Keep the newer verified state
          // if it arrived while the HTTPS snapshot was in flight.
          const state = latest && latest.revision > fresh.revision ? latest : fresh;
          if (!reconciler.acceptSnapshot(state)) throw new Error('Invalid resync snapshot');
          latestDuringResync = undefined;
          resyncing = false;
          await callbacks.snapshot(state, true);
        } catch {
          if (!stopped && current === generation) retry('state-resync-failed');
        }
      };
      const unsubscribe=await control.subscribe(next=>{
        if(stopped || current!==generation) return;
        if (resyncing) { latestDuringResync = next; return; }
        const result=reconciler.receive({type:'state',state:next});
        if(result==='resync') { void resync(); return; }
        if(result==='applied') void callbacks.snapshot(next,false).catch(()=>{
          if (!stopped && current === generation) retry('snapshot-save');
        });
      },()=>{if(current===generation) retry('stream-disconnected');});
      if(stopped || current!==generation) { unsubscribe(); return; }
      close=unsubscribe;
      callbacks.status('online');
      // A newer stream state may arrive before the subscription promise resolves.
      await callbacks.snapshot(reconciler.state ?? snapshot,false); if(stopped || current!==generation) return;
      let healthPending=false, healthFailures=0, lastProbeVisibility=visibilityRevision;
      console.info('[EuphoriaConnection]', 'verified stream ready, probe interval 30s');
      if (!stopped && current===generation) healthTimer=setInterval(() => {
        if(!active || healthPending || resyncing) return;
        const probeVisibility=visibilityRevision;
        if(lastProbeVisibility!==probeVisibility) {
          healthFailures=0;
          lastProbeVisibility=probeVisibility;
        }
        healthPending=true;
        let deadline:ReturnType<typeof setTimeout>;
        const request=control.client.getState();
        const timeout=new Promise<never>((_,reject)=>{deadline=setTimeout(()=>reject(new Error('Health check timed out')),8000);});
        const startedAt = Date.now();
        void Promise.race([request,timeout]).then(()=>{
          if (stopped || current !== generation || probeVisibility!==visibilityRevision) return;
          healthFailures=0;
          failures=0;
          console.info('[EuphoriaConnection]', 'probe ok ms', Date.now()-startedAt);
        }).catch(()=>{
          if (stopped || current !== generation || probeVisibility!==visibilityRevision) return;
          console.warn('[EuphoriaConnection]', 'probe failed ms', Date.now()-startedAt);
          if(++healthFailures>=2) retry('health-check');
        }).finally(()=>clearTimeout(deadline));
        // Do not start another probe while a timed-out native request is still running.
        void request.then(()=>{healthPending=false;},()=>{healthPending=false;});
      },30000);
    } catch { if(!stopped && current===generation) retry('connect'); }
    finally { if(current===generation) connecting=false; }
  };
  const unsubscribeVisibility=visibility?.subscribe(()=>{
    const next=visibility.isActive();
    if(stopped || next===active) return;
    active=next;
    visibilityRevision++;
    if(active && (timer!==undefined || connecting)) {
      if(timer!==undefined) cancel(timer);
      timer=undefined;
      generation++;
      void connect();
    }
  });
  void connect();
  return () => { stopped=true; generation++; unsubscribeVisibility?.(); if(timer!==undefined) cancel(timer); if(healthTimer) clearInterval(healthTimer); close?.(); callbacks.status('unavailable'); };
}
