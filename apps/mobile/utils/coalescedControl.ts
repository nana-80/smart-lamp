import type { StatePatch } from '../../../packages/api-client';

/** One request at a time, merging rapid edits and always sending the last value. */
export function createCoalescedControl(
  send: (patch: StatePatch) => Promise<void>,
  onError: (error: unknown) => void,
  delay = 60,
) {
  let pending: StatePatch | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running = false;
  let stopped = false;
  const drain = async () => {
    if (stopped || running || !pending) return;
    const patch = pending; pending = undefined; running = true;
    const startedAt = Date.now();
    try { await send(patch); console.info('[EuphoriaControl]', 'request confirmed ms', Date.now() - startedAt); }
    catch (error) { pending = undefined; if (!stopped) onError(error); }
    finally { running = false; if (!stopped && pending) void drain(); }
  };
  return {
    update(patch: StatePatch, immediate = false) {
      if (stopped) return;
      pending = { ...pending, ...patch };
      if (immediate) { if (timer !== undefined) clearTimeout(timer); timer = undefined; void drain(); }
      else if (timer === undefined) timer = setTimeout(() => { timer = undefined; void drain(); }, delay);
    },
    stop() { stopped = true; pending = undefined; if (timer !== undefined) clearTimeout(timer); },
  };
}

