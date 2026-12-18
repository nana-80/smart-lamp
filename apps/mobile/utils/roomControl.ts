import type { DeviceState, StatePatch } from '../../../packages/api-client';
import type { ConnectionStatus, RegisteredDevice } from '../services/deviceRegistry';
import type { LocalRoom } from '../services/roomStore';

export type DashboardFilter = 'All' | 'Online' | 'Offline' | 'Rooms' | 'Ungrouped';
export type ControlLight = RegisteredDevice & {status:ConnectionStatus; stateIsStale:boolean};
export type RoomStatus = 'Online' | 'Partially online' | 'Offline' | 'No lights';
export type RoomCardData = {room:LocalRoom; members:ControlLight[]; status:RoomStatus};

export function dashboardRooms(rooms: LocalRoom[], devices: ControlLight[]) {
  const byId=new Map(devices.map(device=>[device.id,device]));
  const grouped=new Set(rooms.flatMap(room=>room.members));
  const cards=rooms.map(room=>{
    const members=room.members.flatMap(id=>{const light=byId.get(id);return light?[light]:[];});
    const online=members.filter(light=>light.status==='online').length;
    const status:RoomStatus=!members.length?'No lights':!online?'Offline':online===members.length?'Online':'Partially online';
    return {room,members,status};
  });
  return {cards,ungrouped:devices.filter(light=>!grouped.has(light.id))};
}
export function roomAppears(status: RoomStatus,filter: DashboardFilter) {
  return filter==='All' || filter==='Rooms' ||
    (filter==='Online' && (status==='Online' || status==='Partially online')) ||
    (filter==='Offline' && (status==='Offline' || status==='Partially online'));
}
export function currentLightState(light: ControlLight,draft?:StatePatch):DeviceState|undefined {
  return light.lastKnownState && {...light.lastKnownState,...draft};
}
export function readyLight(light:ControlLight) {
  return light.status==='online' && !light.stateIsStale && !!light.lastKnownState;
}
export function roomValues(members: ControlLight[],pending:Partial<Record<string,StatePatch>>) {
  const reachable=members.filter(readyLight);
  const lit=reachable.filter(light=>currentLightState(light,pending[light.id])?.power);
  const states=(lit.length?lit:members).flatMap(light=>{
    const state=currentLightState(light,pending[light.id]);
    return state?[state]:[];
  });
  const brightness=states.length?Math.round(states.reduce((sum,state)=>sum+state.brightness,0)/states.length):null;
  const first=states[0];
  const mixedBrightness=states.some(state=>state.brightness!==first.brightness);
  const mixedColour=states.some(({color})=>color.r!==first.color.r || color.g!==first.color.g || color.b!==first.color.b);
  const power=reachable.length===0?'Unknown':lit.length===0?'Off':lit.length===reachable.length?'On':'Mixed';
  return {reachable,lit,brightness,mixedBrightness,mixedColour,color:first?.color,power};
}
export const roomHex = (rgb?:DeviceState['color']) => rgb
  ? '#'+[rgb.r,rgb.g,rgb.b].map(value=>value.toString(16).padStart(2,'0')).join('').toUpperCase()
  : '#FFC36A';
export const roomRgb = (hex:string) => ({r:parseInt(hex.slice(1,3),16),g:parseInt(hex.slice(3,5),16),b:parseInt(hex.slice(5,7),16)});
