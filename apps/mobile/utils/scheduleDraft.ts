export const weekdays = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'] as const;
export const fadeSeconds = [30,60,300,600,900,1200,1800,3600] as const;

export type ScheduleAction = { enabled: boolean; minute: number; fade: boolean; seconds: typeof fadeSeconds[number] };
export type ScheduleDraft = {
  id:string;
  name:string;
  enabled:boolean;
  on:ScheduleAction;
  off:ScheduleAction;
  days:number;
  white:'warm'|'cool';
  targetType:'Lights'|'Rooms';
  targetIds:string[];
};

export const newScheduleDraft = (): ScheduleDraft => ({
  id:'',name:'',enabled:true,on:{enabled:true,minute:420,fade:false,seconds:600},
  off:{enabled:true,minute:1320,fade:false,seconds:600},days:127,white:'warm',targetType:'Lights',targetIds:[],
});

export function toMinute(hour:number, minute:number, pm:boolean) {
  return (hour%12+(pm?12:0))*60+minute;
}
export function fromMinute(time:number) {
  const hour=Math.floor(time/60);
  return {hour:hour%12 || 12,minute:time%60,pm:hour>=12};
}
export function formatTime(time:number) {
  const {hour,minute,pm}=fromMinute(time);
  return hour+':'+String(minute).padStart(2,'0')+(pm?' PM':' AM');
}
export const formatFade = (seconds:number) => seconds<60 ? seconds+' sec' : seconds/60+' min';
export function formatDays(mask:number) {
  if(mask===127) return 'Every day';
  if(mask===31) return 'Mon – Fri';
  return weekdays.filter((_,day)=>mask & (1<<day)).join(', ');
}

export function validateSchedule(schedule:ScheduleDraft, eligibleIds:ReadonlySet<string>):string|null {
  if (!schedule.name.trim()) return 'Enter a schedule name.';
  for (const action of [schedule.on,schedule.off]) {
    if (!Number.isInteger(action.minute) || action.minute<0 || action.minute>=1440) return 'Choose a valid schedule time.';
    if (!fadeSeconds.some(seconds=>seconds===action.seconds)) return 'Choose a supported fade duration.';
  }
  if (!schedule.on.enabled && !schedule.off.enabled) return 'Enable at least one action.';
  if (schedule.on.enabled && schedule.off.enabled && schedule.on.minute===schedule.off.minute) return 'Choose different turn on and turn off times.';
  if (!Number.isInteger(schedule.days) || schedule.days<1 || schedule.days>127) return 'Choose at least one repeat day.';
  if (!schedule.targetIds.length) return 'Select at least one target.';
  if (schedule.targetType==='Rooms') return 'Room scheduling is unavailable.';
  if (schedule.targetIds.some(id=>!eligibleIds.has(id))) return 'Remove unavailable lights and choose an eligible target.';
  return null;
}
