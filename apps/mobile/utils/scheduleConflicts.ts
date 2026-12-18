import type { DeviceSchedule, ScheduleInventory } from '../../../packages/api-client';
import { formatTime, weekdays } from './scheduleDraft';

type Entry = ScheduleInventory['entries'][number];
type Change = {id:string; definition:DeviceSchedule|null};
const day = 86400;
const week = 7 * day;

function windows(entry: Entry) {
  if (!entry.enabled) return [];
  return weekdays.flatMap((_, index) => {
    if (!(entry.days & (1 << index))) return [];
    return (['on','off'] as const).flatMap(action => {
      const {minute,fadeSeconds}=entry[action];
      if (minute<0) return [];
      const overnight=action==='off' && entry.on.minute>=0 && minute<entry.on.minute;
      const time=(index+Number(overnight))*day+minute*60;
      return [{time,start:action==='on'?time:time-fadeSeconds,end:action==='on'?time+fadeSeconds:time}];
    });
  });
}

export function scheduleConflict(inventory:readonly Entry[], changes:readonly Change[], name:(id:string)=>string,
                                 checkIds = new Set(changes.map(change=>change.id))):string|null {
  const edited=new Map(changes.map(change=>[change.id,change.definition]));
  const installs=changes.flatMap(({id,definition})=>definition?[{id,...definition}]:[]);
  const projected=[...installs,...inventory.filter(entry=>!edited.has(entry.id))];
  if (projected.length>8 && installs.some(entry=>checkIds.has(entry.id) && !inventory.some(saved=>saved.id===entry.id))) {
    return 'All eight schedule slots are in use. Delete a schedule to free a slot.';
  }
  const projectedWindows=projected.map(windows);
  for (let i=0;i<installs.length;i++) {
    if (!checkIds.has(projected[i].id)) continue;
    for (let j=0;j<projected.length;j++) {
      if (j<i && checkIds.has(projected[j].id)) continue;
      for (const [index,a] of projectedWindows[i].entries()) {
        for (const b of projectedWindows[j].slice(i===j?index+1:0)) {
          if (a.time%week!==b.time%week && ![-week,0,week].some(shift=>a.start<b.end+shift && b.start+shift<a.end)) continue;
          const time=(seconds:number)=>weekdays[Math.floor((seconds%week)/day)]+' '+formatTime(seconds%day/60);
          return `${name(projected[i].id)} (${time(a.time)}) conflicts with ${name(projected[j].id)} (${time(b.time)}). Edit or disable a schedule and try again.`;
        }
      }
    }
  }
  return null;
}
