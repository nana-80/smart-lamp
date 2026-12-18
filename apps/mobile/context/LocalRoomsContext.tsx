import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useFocusEffect } from 'expo-router';
import { RoomStore, type LocalRoom, type RoomDraft } from '../services/roomStore';
import { Platform } from 'react-native';
import { useRegistry } from './RegistryContext';
import { changeRoomMembership, syncSchedules } from '../services/scheduleDrafts';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { RegistryStore } from '../services/deviceRegistry';

type Rooms = {
  rooms: LocalRoom[];
  loading: boolean;
  error: string | null;
  contains(roomId: string, lightId: string): boolean;
  create(draft: RoomDraft): Promise<string>;
  add(id: string, revision: number, members: string[]): Promise<void>;
  edit: RoomStore['edit'];
  removeMembers: RoomStore['removeMembers'];
  move: RoomStore['move'];
  removeRoom: RoomStore['removeRoom'];
};
const Context = createContext<Rooms | null>(null);

export function LocalRoomsProvider({children,previewStorage}: {children: ReactNode;previewStorage?:RegistryStore}) {
  const {registeredLights, devices, loading: registryLoading, error: registryError} = useRegistry();
  const store = useMemo(() => new RoomStore(registeredLights,previewStorage ?? AsyncStorage,previewStorage?undefined:
    (before,after,save)=>changeRoomMembership(before,after,save,registeredLights())), [registeredLights,previewStorage]);
  const [rooms, setRooms] = useState<LocalRoom[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  useFocusEffect(useCallback(()=>{
    if(!previewStorage) return;
    let active=true;
    void store.load().then(()=>{if(active)setRooms(store.list());}).catch(()=>{if(active)setError('Sample rooms could not be loaded.');})
      .finally(()=>{if(active)setLoading(false);});
    return ()=>{active=false;};
  },[previewStorage,store]));
  useEffect(() => {
    if(previewStorage) return;
    let current = true;
    void store.load().then(() => { if (current) setRooms(store.list()); })
      .catch(() => { if (current) setError('Saved rooms could not be read.'); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [previewStorage,store]);
  const registeredIds = devices.map(light => light.id).sort().join(',');
  useEffect(() => {
    if (loading || registryLoading || registryError || error) return;
    let current = true;
    void store.pruneMissingLights().then(() => { if (current) setRooms(store.list()); })
      .catch(() => { /* Mutations still validate against the current registered lights. */ });
    return () => { current = false; };
  }, [registeredIds, loading, registryLoading, registryError, error, store]);
  const refresh=()=>{
    setRooms(store.list());
    if (!previewStorage && Platform.OS==='android') {
      void syncSchedules(new Set(registeredLights().filter(light=>light.status==='online').map(light=>light.id))).catch(()=>{});
    }
  };
  return <Context.Provider value={{rooms, loading, error,
    contains: (roomId,lightId) => store.contains(roomId,lightId),
    create: async draft => { const id = await store.create(draft); refresh(); return id; },
    add: async (id, revision, members) => { await store.add(id, revision, members); refresh(); },
    edit: async (...args) => {await store.edit(...args);setRooms(store.list());},
    removeMembers: async (...args) => {await store.removeMembers(...args);refresh();},
    move: async (...args) => {await store.move(...args);refresh();},
    removeRoom: async (...args) => {await store.removeRoom(...args);refresh();},
  }}>{children}</Context.Provider>;
}

export function useLocalRooms(): Rooms {
  const rooms = useContext(Context);
  if (!rooms) throw new Error('LocalRoomsProvider is missing.');
  return rooms;
}
