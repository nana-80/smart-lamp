import AsyncStorage from '@react-native-async-storage/async-storage';
import { fadeSeconds, newScheduleDraft, type ScheduleAction, type ScheduleDraft } from '../utils/scheduleDraft';
import { DeviceRequestError, type DeviceSchedule } from '../../../packages/api-client';
import { secureDevice } from './secureDevice';

const key='@euphoria/schedule-drafts/v1';
const previewKey=key+'/preview';
let queue:Promise<unknown>=Promise.resolve();
let syncInFlight:Promise<void>|null=null;
type Delivery = {id:string; target:string; version:string; definition:DeviceSchedule|null; issue?:string};
type ScheduleStore = {drafts:ScheduleDraft[]; pending:Delivery[]};

function serialize<T>(operation:()=>Promise<T>):Promise<T> {
  const update=queue.then(operation);
  queue=update.catch(()=>{});
  return update;
}

function definitionFor(draft:ScheduleDraft):DeviceSchedule {
  const action=(value:ScheduleAction):DeviceSchedule['on']=>({
    minute:value.enabled?value.minute:-1,
    fadeSeconds:value.enabled && value.fade?value.seconds:0,
  });
  // Keep local calendar times on the device even across daylight-saving changes.
  const day=86400;
  const start=Math.floor(Date.now()/1000/day)*day-day;
  const validUntil=start+365*3*day;
  const offset=(at:number)=>-new Date(at*1000).getTimezoneOffset();
  const offsets:[number,number][]=[[start,offset(start)]];
  for (let at=start+day;at<validUntil;at+=day) {
    const current=offset(at);
    if (current===offsets[offsets.length-1][1]) continue;
    let low=(at-day)/60, high=at/60;
    while (high-low>1) {
      const mid=Math.floor((low+high)/2);
      if (offset(mid*60)===current) high=mid;
      else low=mid;
    }
    offsets.push([high*60,current]);
  }
  if (offsets.length>10) throw new Error('This time zone exceeds the light’s schedule capacity.');
  return {enabled:draft.enabled,days:draft.days,warm:draft.white==='warm',on:action(draft.on),off:action(draft.off),validUntil,offsets};
}

export function createScheduleDraftId() {
  return 'draft-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
}

function isAction(value:unknown):value is ScheduleAction {
  if (!value || typeof value!=='object') return false;
  const {enabled, minute, fade, seconds}=value as Partial<ScheduleAction>;
  return typeof enabled==='boolean' && typeof fade==='boolean' &&
    typeof minute==='number' && Number.isInteger(minute) && minute>=0 && minute<1440 &&
    fadeSeconds.some(duration=>duration===seconds);
}

function isDraft(value:unknown):value is ScheduleDraft {
  if (!value || typeof value!=='object') return false;
  const draft=value as Partial<ScheduleDraft>;
  return typeof draft.id==='string' && typeof draft.name==='string' && typeof draft.enabled==='boolean' &&
    typeof draft.days==='number' && Number.isInteger(draft.days) && draft.days>=1 && draft.days<=127 &&
    (draft.white==='warm' || draft.white==='cool') && (draft.targetType==='Lights' || draft.targetType==='Rooms') &&
    Array.isArray(draft.targetIds) && draft.targetIds.every(id=>typeof id==='string') &&
    isAction(draft.on) && isAction(draft.off);
}

async function readStore(preview=false):Promise<ScheduleStore> {
  const raw=await AsyncStorage.getItem(preview?previewKey:key);
  if (!raw) return {drafts:preview?previewDrafts:[],pending:[]};
  const result=JSON.parse(raw) as ScheduleStore|ScheduleDraft[];
  const drafts=Array.isArray(result)?result:result?.drafts;
  if (!Array.isArray(drafts) || !drafts.every(isDraft)) {
    throw new Error('Stored schedule drafts could not be read.');
  }
  if (!Array.isArray(result)) {
    if (!Array.isArray(result.pending)) throw new Error('Stored schedule changes could not be read.');
    return result;
  }
  return {drafts,pending:preview?[]:drafts.flatMap(draft=>draft.targetType==='Lights'?
    draft.targetIds.map(target=>({id:draft.id,target,version:draft.id,definition:definitionFor(draft)})):[])};
}

export async function loadScheduleDrafts(preview=false):Promise<ScheduleDraft[]> {
  return (await readStore(preview)).drafts;
}

export async function loadScheduleDeliveries() {
  return (await readStore()).pending;
}

export function changeScheduleDraft(id:string, draft:ScheduleDraft|null, preview=false) {
  return serialize(async()=>{
    const store=await readStore(preview);
    const previous=store.drafts.find(item=>item.id===id);
    store.drafts=store.drafts.filter(item=>item.id!==id);
    if (draft) store.drafts.push(draft);
    if (!preview) {
      const definition=draft?definitionFor(draft):null;
      const oldDeliveries=store.pending.filter(item=>item.id===id);
      const targets=new Set([...oldDeliveries.map(item=>item.target),...(previous?.targetIds??[]),...(draft?.targetIds??[])]);
      store.pending=store.pending.filter(item=>item.id!==id);
      const version=createScheduleDraftId();
      for (const target of targets) {
        store.pending.push({id,target,version,definition:draft?.targetIds.includes(target)?definition:null});
      }
    }
    await AsyncStorage.setItem(preview?previewKey:key,JSON.stringify(store));
  });
}

export function syncSchedules(available:ReadonlySet<string>):Promise<void> {
  if (syncInFlight) return syncInFlight;
  syncInFlight=(async()=>{
    const {pending}=await readStore();
    // Remove old targets first, so their definitions no longer block replacement schedules.
    for (const item of pending.slice().sort((a,b)=>Number(!!a.definition)-Number(!!b.definition))) {
      if (!available.has(item.target)) continue;
      let issue:string|undefined;
      try {
        const device=secureDevice(item.target);
        await device.client.syncSchedule(item.id,await device.newCommandId(),item.definition);
      } catch (error) {
        issue=error instanceof DeviceRequestError && error.status===409
          ? 'Schedule overlaps another schedule or the light is full.'
          : 'Could not confirm this change on the light.';
      }
      await serialize(async()=>{
        const store=await readStore();
        store.pending=store.pending.flatMap(current=>{
          if (current.id!==item.id || current.target!==item.target || current.version!==item.version) return [current];
          return issue?[{...current,issue}]:[];
        });
        await AsyncStorage.setItem(key,JSON.stringify(store));
      });
    }
  })().finally(()=>{syncInFlight=null;});
  return syncInFlight;
}

export function detachScheduleDevice(target:string):Promise<void> {
  return serialize(async()=>{
    const store=await readStore();
    store.pending=store.pending.filter(item=>item.target!==target);
    store.drafts=store.drafts.map(draft=>({...draft,targetIds:draft.targetIds.filter(id=>id!==target)}));
    await AsyncStorage.setItem(key,JSON.stringify(store));
  });
}

export const schedulePreviewLights = [
  {id:'preview-lamp',name:'Bedroom lamp',productType:'lamp'},
  {id:'preview-strip',name:'Living room strip',productType:'strip'},
] as const;

const previewDrafts:ScheduleDraft[] = [
  {...newScheduleDraft(),id:'a',name:'Morning routine',targetIds:['preview-lamp'],days:31,
    on:{enabled:true,minute:360,fade:false,seconds:600},off:{enabled:true,minute:450,fade:false,seconds:600}},
  {...newScheduleDraft(),id:'b',name:'Evening relaxation',targetIds:['preview-strip'],enabled:false,
    on:{enabled:true,minute:1110,fade:false,seconds:600},off:{enabled:true,minute:1380,fade:false,seconds:600}},
  {...newScheduleDraft(),id:'c',name:'Bedtime',targetIds:['preview-lamp'],enabled:false,
    on:{enabled:false,minute:420,fade:false,seconds:600},off:{enabled:true,minute:1320,fade:false,seconds:600}},
];
