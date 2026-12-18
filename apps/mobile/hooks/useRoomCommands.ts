import { useRef, useState } from 'react';
import type { StatePatch } from '../../../packages/api-client';
import { useLocalRooms } from '../context/LocalRoomsContext';
import { useFeedback } from '../context/FeedbackContext';
import { useRegistry } from '../context/RegistryContext';
import type { CommandResult } from '../services/lightCommands';
import { readyLight, type ControlLight } from '../utils/roomControl';

type Retain = (patch:StatePatch) => StatePatch;
type Target = {light:ControlLight; retain?:Retain; retryPatch?:StatePatch};
type Failed = {light:ControlLight; patch:StatePatch; retain:Retain};
type Field = 'colour' | 'brightness' | 'power';
type Patch = StatePatch | ((light:ControlLight)=>StatePatch);

export function useRoomCommands(roomId:string) {
  const {commandLight}=useRegistry();
  const {contains}=useLocalRooms();
  const notify=useFeedback();
  const [message,setMessage]=useState('');
  const [busy,setBusy]=useState(false);
  const [failed,setFailed]=useState<Failed[]>([]);
  const operation=useRef(0);
  const powerPending=useRef(false);
  const gestures=useRef<Partial<Record<'colour'|'brightness',{targets:Target[]; offline:number}>>>({});

  const send = async (targets:Target[],patch:Patch,final:boolean,offline:number,field:Field) => {
    if(field==='power' && powerPending.current) return;
    const intent=++operation.current;
    const tasks=targets.map(target=>{
      const id=target.light.id;
      const proposed=target.retryPatch ?? (typeof patch==='function'?patch(target.light):patch);
      const update=target.retain ? target.retain(proposed) : proposed;
      if(!Object.keys(update).length) return {light:target.light,patch:update,done:Promise.resolve<CommandResult>('superseded'),retain:()=>({})};
      const ticket=commandLight(id,update,final,{room:true,valid:()=>contains(roomId,id)});
      target.retain=ticket.retain;
      return {light:target.light,patch:update,...ticket};
    });
    if(!final) return;
    setMessage('');setFailed([]);
    if(field==='power') {powerPending.current=true;setBusy(true);}
    try {
      const results=await Promise.all(tasks.map(async task=>({...task,result:await task.done})));
      if(operation.current!==intent) return;
      const confirmed=results.filter(item=>item.result==='confirmed').length;
      const unavailable=offline+results.filter(item=>item.result==='unavailable').length;
      const unsupported=results.filter(item=>item.result==='unsupported').length;
      const failures=results.filter(item=>item.result==='failed');
      if(unavailable || unsupported || failures.length) {
        const detail=[unavailable && `${unavailable} unavailable`,unsupported && `${unsupported} need updated firmware`,
          failures.length && `${failures.length} did not confirm`].filter(Boolean).join(', ');
        const message=`${confirmed} of ${confirmed+unavailable+unsupported+failures.length} lights confirmed. ${detail}.`;
        setMessage(message);
        notify(message,confirmed?'warning':'error');
        setFailed(failures.filter(item=>Object.keys(item.retain(item.patch)).length)
          .map(item=>({light:item.light,patch:item.patch,retain:item.retain})));
      }
    } finally {if(field==='power') {powerPending.current=false;setBusy(false);}}
  };

  return {message,busy,canRetry:failed.length>0,
    change(field:Field, selected:ControlLight[], applicable:ControlLight[], patch:Patch, final=true) {
      const captured={targets:applicable.map(light=>({light})),offline:selected.filter(light=>!readyLight(light)).length};
      if(field==='power') {void send(captured.targets,patch,true,captured.offline,field);return;}
      const gesture=gestures.current[field] ?? captured;
      if(final) delete gestures.current[field];
      else gestures.current[field]=gesture;
      void send(gesture.targets,patch,final,gesture.offline,field);
    },
    retry() {
      if(!failed.length) return;
      const valid=failed.filter(item=>Object.keys(item.retain(item.patch)).length && contains(roomId,item.light.id));
      if(!valid.length) {setFailed([]);setMessage('A newer action replaced this change.');return;}
      void send(valid.map(item=>({light:item.light,retain:item.retain,retryPatch:item.patch})),{},true,0,'power');
    },
  };
}
