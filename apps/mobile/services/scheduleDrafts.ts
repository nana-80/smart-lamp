import AsyncStorage from '@react-native-async-storage/async-storage';
import { fadeSeconds, newScheduleDraft, type ScheduleAction, type ScheduleDraft } from '../utils/scheduleDraft';
import { DeviceRequestError, type DeviceSchedule } from '../../../packages/api-client';
import { secureDevice } from './secureDevice';
import { readLocalRooms, type LocalRoom } from './roomStore';
import { scheduleConflict } from '../utils/scheduleConflicts';

const key='@euphoria/schedule-drafts/v1';
const previewKey=key+'/preview';
let queue:Promise<unknown>=Promise.resolve();
let syncInFlight:Promise<void>|null=null;
type Delivery = {id:string; scheduleId?:string; target:string; version:string; definition:DeviceSchedule|null; issue?:string};
type RoomInstall = {scheduleId:string; target:string; definition:DeviceSchedule};
type ScheduleStore = {drafts:ScheduleDraft[]; pending:Delivery[]; roomPlan:RoomInstall[]};
type ScheduleDevice = {id:string; name:string; status:string};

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
  if (!raw) return {drafts:preview?previewDrafts:[],pending:[],roomPlan:[]};
  const result=JSON.parse(raw) as (Omit<ScheduleStore,'roomPlan'> & {roomPlan?:RoomInstall[]})|ScheduleDraft[];
  const drafts=Array.isArray(result)?result:result?.drafts;
  if (!Array.isArray(drafts) || !drafts.every(isDraft)) {
    throw new Error('Stored schedule drafts could not be read.');
  }
  if (!Array.isArray(result)) {
    if (!Array.isArray(result.pending)) throw new Error('Stored schedule changes could not be read.');
    if (result.roomPlan!==undefined && !Array.isArray(result.roomPlan)) throw new Error('Stored room schedule changes could not be read.');
    return {...result,roomPlan:result.roomPlan ?? []};
  }
  return {drafts,roomPlan:[],pending:preview?[]:drafts.flatMap(draft=>draft.targetType==='Lights'?
    draft.targetIds.map(target=>({id:draft.id,target,version:draft.id,definition:definitionFor(draft)})):[])};
}

const roomExecutableId=(id:string)=>'room-'+id;
const deliveryKey=(target:string,id:string)=>target+'/'+id;
const planKey=(item:Pick<RoomInstall,'target'|'scheduleId'>)=>deliveryKey(item.target,item.scheduleId);
const writeStore=(store:ScheduleStore,preview=false)=>AsyncStorage.setItem(preview?previewKey:key,JSON.stringify(store));

function normaliseRoomTargets(drafts:ScheduleDraft[],rooms:LocalRoom[]) {
  return drafts.map(draft=>{
    if (draft.targetType!=='Rooms') return draft;
    const targetIds=draft.targetIds.filter(id=>rooms.some(room=>room.id===id));
    if (targetIds.length===draft.targetIds.length) return draft;
    return {...draft,targetIds,enabled:targetIds.length>0 && draft.enabled};
  });
}

function roomPlanFor(drafts:ScheduleDraft[],rooms:LocalRoom[],previous:RoomInstall[],changedId?:string) {
  return drafts.flatMap(draft=>{
    if (draft.targetType!=='Rooms') return [];
    const targets=new Set(rooms.filter(room=>draft.targetIds.includes(room.id)).flatMap(room=>room.members));
    if (!targets.size) return [];
    const definition=(draft.id!==changedId && previous.find(item=>item.scheduleId===draft.id)?.definition) || definitionFor(draft);
    return [...targets].map(target=>({scheduleId:draft.id,target,definition}));
  });
}

function roomDelta(previous:RoomInstall[],next:RoomInstall[]):Delivery[] {
  const oldByKey=new Map(previous.map(item=>[planKey(item),item]));
  const newByKey=new Map(next.map(item=>[planKey(item),item]));
  const version=createScheduleDraftId();
  const delivery=(item:RoomInstall,definition:DeviceSchedule|null)=>({
    id:roomExecutableId(item.scheduleId),scheduleId:item.scheduleId,target:item.target,version,definition,
  });
  return [
    ...previous.filter(item=>!newByKey.has(planKey(item))).map(item=>delivery(item,null)),
    ...next.filter(item=>JSON.stringify(item.definition)!==JSON.stringify(oldByKey.get(planKey(item))?.definition))
      .map(item=>delivery(item,item.definition)),
  ];
}

function mergeDeliveries(existing:Delivery[],changes:Delivery[]) {
  const merged=new Map(existing.map(item=>[deliveryKey(item.target,item.id),item]));
  for (const item of changes) merged.set(deliveryKey(item.target,item.id),item);
  return [...merged.values()];
}

async function reconciledStore() {
  const store=await readStore();
  const rooms=await readLocalRooms();
  const drafts=normaliseRoomTargets(store.drafts,rooms);
  const roomPlan=roomPlanFor(drafts,rooms,store.roomPlan);
  const changes=roomDelta(store.roomPlan,roomPlan);
  if (changes.length || drafts.some((draft,index)=>draft!==store.drafts[index])) {
    Object.assign(store,{drafts,roomPlan,pending:mergeDeliveries(store.pending,changes)});
    await writeStore(store);
  }
  return {store,rooms};
}

function scheduleName(drafts:ScheduleDraft[],id:string) {
  return drafts.find(draft=>draft.id===id || roomExecutableId(draft.id)===id)?.name ?? 'Saved schedule '+id;
}

function checkClock(definition:DeviceSchedule,utc:number) {
  if (definition.enabled && (utc<definition.offsets[0][0] || utc>=definition.validUntil)) {
    throw new Error('Wait for the light’s clock to sync. If this schedule’s time zone coverage expired, edit and save it again.');
  }
}

async function preflight(store:ScheduleStore,changes:Delivery[],devices:readonly ScheduleDevice[],drafts=store.drafts) {
  const pending=mergeDeliveries(store.pending,changes);
  const targets=new Set(changes.filter(item=>item.definition).map(item=>item.target));
  for (const target of targets) {
    const device=devices.find(light=>light.id===target);
    const planned=pending.filter(item=>item.target===target);
    const newEntries=changes.filter(item=>item.target===target && item.definition);
    const checkIds=new Set(newEntries.map(item=>item.id));
    const name=(id:string)=>scheduleName(drafts,id);
    const known=store.drafts.flatMap(draft=>draft.targetType==='Lights' && draft.targetIds.includes(target)
      ?[{id:draft.id,...definitionFor(draft)}]:[]);
    known.push(...store.roomPlan.filter(item=>item.target===target)
      .map(item=>({id:roomExecutableId(item.scheduleId),...item.definition})));
    const localConflict=scheduleConflict(known,planned,name,checkIds);
    if (localConflict) throw new Error(`${device?.name ?? target} · ${localConflict}`);
    if (!newEntries.some(item=>item.scheduleId && item.definition?.enabled)) continue;
    if (device?.status!=='online') throw new Error(`${device?.name ?? target} is offline. Bring it online to check room schedule conflicts before making this change.`);
    try {
      const inventory=await secureDevice(target).client.getScheduleInventory();
      for (const entry of newEntries) if (entry.scheduleId && entry.definition) checkClock(entry.definition,inventory.utc);
      const conflict=scheduleConflict(inventory.entries,planned,name,checkIds);
      if (conflict) throw new Error(conflict);
    } catch (error) {
      const detail=error instanceof DeviceRequestError && error.status===404
        ? 'Update this light’s firmware to check room schedules.'
        : error instanceof Error ? error.message : 'Could not confirm its schedule inventory.';
      throw new Error(`${device.name} · ${detail}`);
    }
  }
}

export function changeRoomMembership(before:LocalRoom[],after:LocalRoom[],save:()=>Promise<void>,devices:readonly ScheduleDevice[]) {
  return serialize(async()=>{
    const {store}=await reconciledStore();
    const oldPlan=roomPlanFor(store.drafts,before,store.roomPlan);
    const nextPlan=roomPlanFor(store.drafts,after,store.roomPlan);
    await preflight(store,roomDelta(oldPlan,nextPlan),devices);
    // The persisted room record is the desired state. Reconciliation can rebuild
    // its delta after a crash using the schedule store's last durable plan.
    await save();
  });
}

export async function loadScheduleDrafts(preview=false):Promise<ScheduleDraft[]> {
  if (preview) return (await readStore(true)).drafts;
  return serialize(async()=>(await reconciledStore()).store.drafts);
}

export async function loadScheduleDeliveries() {
  return serialize(async()=>(await reconciledStore()).store.pending);
}

export function changeScheduleDraft(id:string, draft:ScheduleDraft|null, preview=false, devices:readonly ScheduleDevice[]=[]) {
  return serialize(async()=>{
    const {store,rooms}=preview ? {store:await readStore(true),rooms:[]} : await reconciledStore();
    const previous=store.drafts.find(item=>item.id===id);
    const drafts=store.drafts.filter(item=>item.id!==id);
    if (draft) drafts.push(draft);
    if (!preview) {
      if (draft?.targetType==='Rooms' && (draft.enabled && !draft.targetIds.length ||
          draft.targetIds.some(target=>!rooms.some(room=>room.id===target)))) throw new Error('Choose an available room.');
      const definition=draft?.targetType==='Lights'?definitionFor(draft):null;
      const oldDeliveries=store.pending.filter(item=>item.id===id && !item.scheduleId);
      const targets=new Set([...oldDeliveries.map(item=>item.target),
        ...(previous?.targetType==='Lights'?previous.targetIds:[]),...(draft?.targetType==='Lights'?draft.targetIds:[])]);
      const version=createScheduleDraftId();
      const roomPlan=roomPlanFor(drafts,rooms,store.roomPlan,id);
      const changes=[...roomDelta(store.roomPlan,roomPlan),...[...targets].map(target=>({
        id,target,version,definition:draft?.targetIds.includes(target)?definition:null,
      }))];
      await preflight(store,changes,devices,drafts);
      Object.assign(store,{roomPlan,pending:mergeDeliveries(store.pending,changes)});
    }
    await writeStore({...store,drafts},preview);
  });
}

export function syncSchedules(available:ReadonlySet<string>):Promise<void> {
  if (syncInFlight) return syncInFlight;
  syncInFlight=(async()=>{
    const pending=await loadScheduleDeliveries();
    for (const queued of pending.slice().sort((a,b)=>Number(!!a.definition)-Number(!!b.definition))) {
      if (!available.has(queued.target)) continue;
      await serialize(async()=>{
        const {store}=await reconciledStore();
        const item=store.pending.find(current=>current.id===queued.id && current.target===queued.target && current.version===queued.version);
        if (!item) return;
        const pendingOnLight=store.pending.filter(entry=>entry.target===item.target);
        if (item.definition && pendingOnLight.some(entry=>!entry.definition)) return;
        let issue:string|undefined;
        try {
          const device=secureDevice(item.target);
          if (item.scheduleId && item.definition) {
            const inventory=await device.client.getScheduleInventory();
            checkClock(item.definition,inventory.utc);
            const conflict=scheduleConflict(inventory.entries,pendingOnLight,id=>scheduleName(store.drafts,id),new Set([item.id]));
            if (conflict) throw new Error(conflict);
          }
          await device.client.syncSchedule(item.id,await device.newCommandId(),item.definition,!!item.scheduleId);
        } catch (error) {
          issue=error instanceof DeviceRequestError && error.status===409
            ? 'Schedule overlaps another schedule or the light is full.'
            : error instanceof DeviceRequestError && error.status===404 && item.scheduleId
              ? 'Update this light’s firmware to sync room schedules.'
              : error instanceof Error && !(error instanceof DeviceRequestError)
                ? error.message : 'Could not confirm this change on the light.';
        }
        store.pending=store.pending.flatMap(current=>current!==item?[current]:issue?[{...item,issue}]:[]);
        await writeStore(store);
      });
    }
  })().finally(()=>{syncInFlight=null;});
  return syncInFlight;
}

export function detachScheduleDevice(target:string):Promise<void> {
  return serialize(async()=>{
    const store=await readStore();
    store.pending=store.pending.filter(item=>item.target!==target || item.scheduleId);
    store.drafts=store.drafts.map(draft=>draft.targetType==='Lights'
      ? {...draft,targetIds:draft.targetIds.filter(id=>id!==target)} : draft);
    await writeStore(store);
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
