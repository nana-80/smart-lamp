import AsyncStorage from '@react-native-async-storage/async-storage';
import { isDeviceIconKey, type DeviceIconKey } from './deviceIcons';
import type { RegisteredDevice, RegistryStore } from './deviceRegistry';

export const roomCapacity = 10;
export const roomNameLimit = 48;
export type RoomDraft = {name: string; icon: DeviceIconKey; members: string[]};
export type LocalRoom = RoomDraft & {id: string; revision: number};
type RoomData = {version: 1; nextId: number; rooms: LocalRoom[]};
const key = '@euphoria/rooms/v1';
const canonicalName = (name: string) => name.trim().normalize('NFKC').toLowerCase();
const physicalId = /^euphoria-[0-9a-f]{12}$/;
type MembershipChange = (before:LocalRoom[], after:LocalRoom[], save:()=>Promise<void>)=>Promise<void>;

export function isRoomLight(device: RegisteredDevice) {
  return physicalId.test(device.id) && (device.productType === 'lamp' || device.productType === 'strip');
}

function validData(value: unknown): value is RoomData {
  if (!value || typeof value !== 'object') return false;
  const data = value as RoomData;
  if (data.version !== 1 || !Number.isSafeInteger(data.nextId) || data.nextId < 1 || !Array.isArray(data.rooms)) return false;
  const ids = new Set<string>(), names = new Set<string>(), members = new Set<string>();
  for (const room of data.rooms) {
    if (!room || typeof room.id !== 'string' || !/^room-[1-9]\d*$/.test(room.id) ||
        Number(room.id.slice(5)) >= data.nextId || ids.has(room.id) ||
        typeof room.name !== 'string' || !canonicalName(room.name) || room.name.length > roomNameLimit ||
        names.has(canonicalName(room.name)) || !isDeviceIconKey(room.icon) ||
        !Number.isSafeInteger(room.revision) || room.revision < 1 ||
        !Array.isArray(room.members) || room.members.length > roomCapacity) return false;
    ids.add(room.id);
    names.add(canonicalName(room.name));
    for (const id of room.members) {
      if (typeof id !== 'string' || !physicalId.test(id) || members.has(id)) return false;
      members.add(id);
    }
  }
  return true;
}

async function readRooms(storage:RegistryStore) {
  const raw = await storage.getItem(key);
  const data: unknown = raw == null ? {version: 1, nextId: 1, rooms: []} : JSON.parse(raw);
  if (!validData(data)) throw new Error('Saved rooms could not be read.');
  return data;
}

export async function readLocalRooms() {
  return (await readRooms(AsyncStorage)).rooms;
}

export class RoomStore {
  private data: RoomData | undefined;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly devices: () => readonly RegisteredDevice[],
              private readonly storage: RegistryStore = AsyncStorage,
              private readonly changeMembership:MembershipChange = async(_before,_after,save)=>save()) {}

  private serial<T>(task: () => Promise<T>): Promise<T> {
    const result = this.queue.then(task);
    this.queue = result.catch(() => undefined);
    return result;
  }

  private loaded(): RoomData {
    if (!this.data) throw new Error('Saved rooms are unavailable.');
    return this.data;
  }

  private async save(data: RoomData) {
    await this.storage.setItem(key, JSON.stringify(data));
    this.data = data;
  }

  private saveMembership(data: RoomData) {
    return this.changeMembership(this.loaded().rooms,data.rooms,()=>this.save(data));
  }

  private atRevision(data: RoomData,id:string,revision:number) {
    const room=data.rooms.find(item=>item.id===id);
    if(!room) throw new Error('This room is unavailable.');
    if(room.revision!==revision) throw new Error('This room changed. Review the latest details and retry.');
    return room;
  }

  load() {
    return this.serial(async () => {
      this.data = await readRooms(this.storage);
    });
  }

  list(): LocalRoom[] {
    return this.loaded().rooms.map(room => ({...room, members: [...room.members]}));
  }

  contains(roomId: string, lightId: string): boolean {
    return this.loaded().rooms.some(room=>room.id===roomId && room.members.includes(lightId));
  }

  private validateMembers(rooms: LocalRoom[], current: LocalRoom | undefined, ids: string[]) {
    const memberIds = [...new Set(ids)];
    if (memberIds.length > roomCapacity) throw new Error('A room can hold up to 10 lights.');
    const eligible = new Set(this.devices().filter(isRoomLight).map(light => light.id));
    for (const id of memberIds) {
      if (!eligible.has(id)) throw new Error('A selected light is no longer registered. Update your selection.');
      if (rooms.some(room => room.id !== current?.id && room.members.includes(id))) {
        throw new Error('A selected light already belongs to another room. Update your selection.');
      }
    }
    return memberIds;
  }

  create(draft: RoomDraft) {
    return this.serial(async () => {
      const data = this.loaded();
      const name = draft.name.trim();
      if (!canonicalName(name) || name.length > roomNameLimit || !isDeviceIconKey(draft.icon)) {
        throw new Error('Enter a room name and choose a room icon.');
      }
      if (data.rooms.some(room => canonicalName(room.name) === canonicalName(name))) {
        throw new Error('A room already has that name.');
      }
      const room: LocalRoom = {id: 'room-' + data.nextId, revision: 1, name, icon: draft.icon,
        members: this.validateMembers(data.rooms, undefined, draft.members)};
      await this.saveMembership({...data, nextId: data.nextId + 1, rooms: [...data.rooms, room]});
      return room.id;
    });
  }

  add(id: string, revision: number, additions: string[]) {
    return this.serial(async () => {
      const data = this.loaded();
      const room = this.atRevision(data,id,revision);
      const members = this.validateMembers(data.rooms, room, [...room.members, ...additions]);
      if (members.length === room.members.length) return;
      const next = {...room, members, revision: room.revision + 1};
      await this.saveMembership({...data, rooms: data.rooms.map(item => item.id === id ? next : item)});
    });
  }

  edit(id:string,revision:number,patch:Partial<Pick<RoomDraft,'name'|'icon'>>) {
    return this.serial(async()=>{
      const data=this.loaded();
      const room=this.atRevision(data,id,revision);
      const name=patch.name?.trim() ?? room.name;
      const icon=patch.icon ?? room.icon;
      if(!canonicalName(name) || name.length>roomNameLimit || !isDeviceIconKey(icon)) throw new Error('Enter a valid room name and icon.');
      if(data.rooms.some(item=>item.id!==id && canonicalName(item.name)===canonicalName(name))) throw new Error('A room already has that name.');
      if(name===room.name && icon===room.icon) return;
      await this.save({...data,rooms:data.rooms.map(item=>item.id===id?{...room,name,icon,revision:revision+1}:item)});
    });
  }

  removeMembers(id:string,revision:number,ids:string[]) {
    return this.serial(async()=>{
      const data=this.loaded();
      const room=this.atRevision(data,id,revision);
      if(ids.some(member=>!room.members.includes(member))) throw new Error('A selected light is no longer in this room.');
      const members=room.members.filter(member=>!ids.includes(member));
      if(members.length===room.members.length) return;
      await this.saveMembership({...data,rooms:data.rooms.map(item=>item.id===id?{...room,members,revision:revision+1}:item)});
    });
  }

  move(sourceId:string,sourceRevision:number,destinationId:string,destinationRevision:number,lightId:string) {
    return this.serial(async()=>{
      const data=this.loaded();
      const source=this.atRevision(data,sourceId,sourceRevision);
      const destination=this.atRevision(data,destinationId,destinationRevision);
      if(source===destination || !source.members.includes(lightId)) throw new Error('The light’s room changed. Review its assignment.');
      const withoutSource=data.rooms.filter(room=>room.id!==sourceId);
      const members=this.validateMembers(withoutSource,destination,[...destination.members,lightId]);
      await this.saveMembership({...data,rooms:data.rooms.map(room=>{
        if(room.id===sourceId) return {...source,revision:sourceRevision+1,members:source.members.filter(member=>member!==lightId)};
        if(room.id===destinationId) return {...destination,revision:destinationRevision+1,members};
        return room;
      })});
    });
  }

  removeRoom(id:string,revision:number) {
    return this.serial(async()=>{
      const data=this.loaded();
      this.atRevision(data,id,revision);
      await this.saveMembership({...data,rooms:data.rooms.filter(room=>room.id!==id)});
    });
  }

  pruneMissingLights() {
    return this.serial(async () => {
      const data = this.loaded();
      const known = new Set(this.devices().filter(isRoomLight).map(light => light.id));
      const rooms = data.rooms.map(room => {
        const members = room.members.filter(id => known.has(id));
        return members.length === room.members.length ? room : {...room, members, revision: room.revision + 1};
      });
      if (rooms.some((room, index) => room !== data.rooms[index])) await this.saveMembership({...data, rooms});
    });
  }
}
