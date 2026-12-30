import { MAX_RAW_CODE_CHARS } from '../save/savecode.js';

// A single cancellable job; callers terminate the previous job before starting one.
// Never fall back to synchronous parsing when workers are unavailable.
export function startImportJob(input, {
  workerFactory = () => new Worker(new URL('../save/import-worker.js', import.meta.url), { type: 'module' }),
  setTimer = setTimeout, clearTimer = clearTimeout, timeoutMs = 10000,
} = {}) {
  let worker, timer, settled = false, resolve;
  const promise = new Promise(r => { resolve = r; });
  const finish = result => {
    if (settled) return;
    settled = true;
    clearTimer(timer);
    worker?.terminate();
    resolve(result);
  };
  const cancel = () => finish({ ok: false, cancelled: true });
  const tooLarge = typeof input === 'string' ? input.length > MAX_RAW_CODE_CHARS : input?.size > MAX_RAW_CODE_CHARS;
  if (tooLarge) finish({ ok: false, error: 'That backup is too large. Nothing was changed.' });
  else {
    try {
      worker = workerFactory();
      worker.onmessage = ev => finish(ev.data);
      worker.onerror = () => finish({ ok: false, error: 'This backup could not be checked safely. Nothing was changed.' });
      worker.onmessageerror = worker.onerror;
      timer = setTimer(() => finish({ ok: false, error: 'Checking this backup took too long. Nothing was changed.' }), timeoutMs);
      worker.postMessage(input);
    } catch { finish({ ok: false, error: 'This browser cannot check backups in the background. Try an updated browser. Nothing was changed.' }); }
  }
  return { promise, cancel };
}
