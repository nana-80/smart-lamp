import { DeviceRequestError, type DeviceState, type StatePatch } from '../../../packages/api-client';

const fields = ['power','brightness','color','effect'] as const;
type Field = typeof fields[number];
export type CommandResult = 'confirmed' | 'superseded' | 'unavailable' | 'unsupported' | 'failed';
export type CommandOptions = {room?: boolean; valid?: () => boolean};
type Entry = {
  field: Field;
  patch: StatePatch;
  options: CommandOptions;
  done: (result: CommandResult) => void;
};
type Transport = {
  supportsGuard(): Promise<boolean>;
  read(): Promise<DeviceState>;
  send(patch: StatePatch, expected?: DeviceState): Promise<DeviceState>;
};
type Lane = {
  latest: Map<Field,Entry>;
  current: Map<Field,Entry>;
  queued: Map<Field,Entry>;
  timer?: ReturnType<typeof setTimeout>;
  transport?: Transport;
  guarded?: boolean;
  profileBoot?: string;
  running: boolean;
  waiting: boolean;
  epoch: number;
};
type Hooks = {
  transport(id: string): Transport;
  snapshot(id: string): DeviceState | undefined;
  observe(id: string, state: DeviceState, newBoot: boolean): Promise<unknown>;
  online(id: string): boolean;
  pending(id: string, patch: StatePatch): void;
};

const priority: CommandResult[] = ['failed','unsupported','unavailable','superseded','confirmed'];
const collect = (entries: Iterable<Entry>): StatePatch => Object.assign({}, ...Array.from(entries, entry=>entry.patch));

/** Shared by local gestures and room fan-out. A lane holds at most one in-flight write. */
export class LightCommands {
  private lanes = new Map<string,Lane>();
  private ready = new Set<string>();
  private running = 0;

  constructor(private readonly hooks: Hooks,private readonly concurrency=3,private readonly delay=60) {}

  update(id: string, patch: StatePatch, final: boolean, options: CommandOptions = {}): Promise<CommandResult> {
    if (!this.hooks.online(id) || options.valid?.()===false) return Promise.resolve('unavailable');
    let lane=this.lanes.get(id);
    if (!lane) {
      lane={latest:new Map(),current:new Map(),queued:new Map(),running:false,waiting:false,epoch:0};
      this.lanes.set(id,lane);
    }
    const target=lane;
    const results=fields.flatMap(field=>{
      if (patch[field]===undefined) return [];
      return [new Promise<CommandResult>(done=>{
        target.current.get(field)?.done('superseded');
        const entry={field,patch:{[field]:patch[field]},options,done};
        target.latest.set(field,entry);
        target.current.set(field,entry);
        target.queued.set(field,entry);
      })];
    });
    if (!results.length) return Promise.resolve('superseded');
    this.publish(id,target);
    if(final) {
      clearTimeout(target.timer);
      target.timer=undefined;
      this.enqueue(id,target);
    } else if(!target.timer && !target.waiting) {
      target.timer=setTimeout(()=>{
        target.timer=undefined;
        this.enqueue(id,target);
      },this.delay);
    }
    return Promise.all(results).then(outcomes=>priority.find(result=>outcomes.includes(result)) ?? 'failed');
  }

  capture(id: string, patch: StatePatch): (next: StatePatch) => StatePatch {
    const lane=this.lanes.get(id);
    const snapshot=fields.filter(field=>patch[field]!==undefined).map(field=>[field,lane?.latest.get(field)] as const);
    return next=>lane && this.lanes.get(id)===lane ? Object.fromEntries(snapshot
      .filter(([field,entry])=>entry && lane.latest.get(field)===entry && next[field]!==undefined)
      .map(([field])=>[field,next[field]])) : {};
  }

  remove(id: string) {
    const lane=this.lanes.get(id);
    if (!lane) return;
    clearTimeout(lane.timer);
    this.ready.delete(id);
    if(!lane.running) this.lanes.delete(id);
    lane.epoch++;
    lane.timer=undefined;
    lane.waiting=false;
    lane.guarded=undefined;
    lane.profileBoot=undefined;
    for (const entry of lane.current.values()) entry.done('unavailable');
    lane.current.clear();
    lane.queued.clear();
    lane.latest.clear();
    this.hooks.pending(id,{});
  }

  clear() {
    for(const id of this.lanes.keys()) this.remove(id);
  }

  private publish(id: string,lane: Lane) {
    if(this.lanes.get(id)===lane) this.hooks.pending(id,collect(lane.current.values()));
  }

  private enqueue(id: string,lane: Lane) {
    if(this.lanes.get(id)!==lane) return;
    lane.waiting=true;
    if (!lane.running) this.ready.add(id);
    this.drain();
  }

  private drain() {
    while(this.running<this.concurrency && this.ready.size) {
      const id=this.ready.values().next().value!;
      this.ready.delete(id);
      const lane=this.lanes.get(id);
      if(!lane || !lane.queued.size) continue;
      lane.waiting=false;
      lane.running=true;
      const queued=[...lane.queued.values()];
      lane.queued.clear();
      this.running++;
      void this.send(id,lane,queued).finally(()=>{
        this.running--;
        lane.running=false;
        if(lane.waiting) this.enqueue(id,lane);
        else if(!lane.timer && !lane.latest.size && this.lanes.get(id)===lane) this.lanes.delete(id);
        this.drain();
      });
    }
  }

  private async send(id: string,lane: Lane,entries: Entry[]) {
    const epoch=lane.epoch;
    const live=()=>this.lanes.get(id)===lane && lane.epoch===epoch;
    const finish=(entry: Entry,result: CommandResult) => {
      if(lane.current.get(entry.field)!==entry) return;
      lane.current.delete(entry.field);
      entry.done(result);
    };
    const eligible=()=>entries.filter(entry=>{
      if(!live() || lane.current.get(entry.field)!==entry) return false;
      if(!this.hooks.online(id) || entry.options.valid?.()===false) {finish(entry,'unavailable');return false;}
      if(entry.options.room && lane.guarded===false) {finish(entry,'unsupported');return false;}
      return true;
    });
    try {
      const boot=this.hooks.snapshot(id)?.bootId;
      if(lane.profileBoot!==boot) lane.guarded=undefined;
      if (!eligible().length) return;
      const transport=lane.transport ??= this.hooks.transport(id);
      if(lane.guarded===undefined) {
        const supported=await transport.supportsGuard().catch(()=>undefined);
        if(!live()) return;
        lane.guarded=supported;
        lane.profileBoot=boot;
      }
      if(lane.guarded!==true) {
        for(const entry of eligible()) if(entry.options.room) finish(entry,lane.guarded===false?'unsupported':'failed');
      }
      if(!eligible().length) return;
      let expected=lane.guarded ? this.hooks.snapshot(id) ?? await transport.read() : undefined;
      for(let attempt=0;attempt<2;attempt++) {
        const active=eligible();
        if(!active.length) return;
        try {
          const state=await transport.send(collect(active),expected);
          if(!live()) return;
          await this.hooks.observe(id,state,false);
          for(const entry of active) finish(entry,'confirmed');
          return;
        } catch(error) {
          const ambiguous=!(error instanceof DeviceRequestError) || error.code==='state_changed';
          if(!expected || attempt || !ambiguous) throw error;
          const confirmed=await transport.read();
          if(!live()) return;
          await this.hooks.observe(id,confirmed,true);
          // A new boot invalidates this intent. Reconnect uses the new state only.
          if(confirmed.bootId!==expected.bootId) throw error;
          expected=confirmed;
          const remaining=eligible();
          if(remaining.every(entry=>JSON.stringify(confirmed[entry.field])===JSON.stringify(entry.patch[entry.field]))) {
            for(const entry of remaining) finish(entry,'confirmed');
            return;
          }
        }
      }
    } catch {
      for(const entry of eligible()) finish(entry,'failed');
    } finally { this.publish(id,lane); }
  }
}
