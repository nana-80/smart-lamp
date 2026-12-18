import { NativeEventEmitter, NativeModules, Platform } from 'react-native';
import { DeviceClient, DeviceRequestError, validState, type DeviceState, type StatePatch, type TrustedTransport } from '../../../packages/api-client';

interface NativeControl {
  newCommandId(): Promise<string>;
  forgetDevice?(host:string): Promise<void>;
  request(host:string, method:string, path:string, commandId:string|null, body:string|null): Promise<{status:number;body:string}>;
  openStream(host:string, streamId:string): Promise<void>;
  closeStream(streamId:string): Promise<void>;
  addListener(name:string):void; removeListeners(count:number):void;
}
function module(): NativeControl {
  const value=NativeModules.EuphoriaSecureControl as NativeControl | undefined;
  if(Platform.OS!=='android' || !value) throw new Error('Secure control requires the Android app.');
  return value;
}
function hostFor(id:string):string { if(!/^euphoria-[0-9a-f]{12}$/.test(id)) throw new Error('Invalid light identity.'); return `${id}.local`; }
export function canForgetDevice(): boolean {
  const value = NativeModules.EuphoriaSecureControl as NativeControl | undefined;
  return Platform.OS === 'android' && typeof value?.forgetDevice === 'function';
}
export async function forgetDevice(id: string): Promise<void> {
  const native = module();
  if (!native.forgetDevice) throw new Error('This Android build cannot remove saved device credentials.');
  await native.forgetDevice(hostFor(id));
}
export function secureDevice(id:string) {
  const host=hostFor(id); const native=module();
  const transport:TrustedTransport={async request(method,path,options) {
    const response=await native.request(host,method,path,options?.commandId ?? null,options?.body ? JSON.stringify(options.body) : null);
    if(response.status<200 || response.status>=300) {
      let code: string | undefined;
      try {
        const parsed=JSON.parse(response.body) as {code?:unknown} | null;
        if(typeof parsed?.code==='string') code=parsed.code;
      } catch { /* Older firmware can return a non-JSON error. */ }
      throw new DeviceRequestError(response.status,code);
    }
    if(!response.body) return undefined;
    return JSON.parse(response.body) as unknown;
  }};
  const client=new DeviceClient(transport);
  return {
    client,
    newCommandId: () => native.newCommandId(),
    async update(patch:StatePatch):Promise<DeviceState> { return client.updateState(await native.newCommandId(),patch); },
    async saveScene(scene: import('../../../packages/api-client').Scene, update=false) { return client.saveScene(await native.newCommandId(),scene,update); },
    async deleteScene(id:string) { return client.deleteScene(await native.newCommandId(),id); },
    async applyScene(id:string) { return client.applyScene(await native.newCommandId(),id); },
    async subscribe(onState:(state:DeviceState)=>void,onDisconnect:()=>void):Promise<()=>void> {
      const streamId=await native.newCommandId();
      const emitter=new NativeEventEmitter(NativeModules.EuphoriaSecureControl);
      const subscription=emitter.addListener('EuphoriaDeviceStream',(raw: unknown)=>{
        if(!raw || typeof raw!=='object' || !('host' in raw) || !('kind' in raw)) return;
        const event=raw as {host:unknown;streamId?:unknown;kind:unknown;payload?:unknown};
        if(event.host!==host || event.streamId!==streamId) return;
        if(event.kind==='closed' || event.kind==='error') { onDisconnect(); return; }
        if(event.kind==='message' && typeof event.payload==='string' && event.payload) try { const value:unknown=JSON.parse(event.payload); if(value && typeof value==='object' && 'type' in value && value.type==='state' && 'state' in value && validState(value.state)) onState(value.state); else onDisconnect(); } catch { onDisconnect(); }
      });
      try { await native.openStream(host,streamId); } catch(error) { subscription.remove(); void native.closeStream(streamId); throw error; }
      return () => { subscription.remove(); void native.closeStream(streamId); };
    },
  };
}
