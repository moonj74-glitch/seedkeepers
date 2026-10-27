// All untrusted backup reading, parsing, checksumming and validation happens here.
import { decodeSave, MAX_RAW_CODE_CHARS } from './savecode.js';
self.onmessage = async ({ data }) => {
  try {
    let code = data;
    if (typeof Blob !== 'undefined' && data instanceof Blob) {
      if (data.size > MAX_RAW_CODE_CHARS) throw new Error('That backup is too large.');
      code = await data.text();
    }
    const result = decodeSave(code);
    self.postMessage(result);
  } catch {
    self.postMessage({ ok: false, error: 'This backup could not be checked. Nothing was changed.' });
  }
};
