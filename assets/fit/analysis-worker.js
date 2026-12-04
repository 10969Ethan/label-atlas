import { analyzePhoto } from './analysis-core.js';

const post = m => self.postMessage(m);
// a rejected promise that nobody awaited still has to reach the page, or the status line hangs
self.addEventListener('unhandledrejection', e => post({ error: e.reason?.message || String(e.reason) }));
// iOS before 16.4 has no 2D OffscreenCanvas in workers; transformers.js needs one to read images.
// Say so at once so the page can run the reader itself instead.
function canDraw() { try { return !!new OffscreenCanvas(1, 1).getContext('2d'); } catch { return false; } }
self.onmessage = async ({ data }) => {
  if (!canDraw()) { post({ error: 'NO_OFFSCREEN' }); return; }
  // heartbeat: long model steps send no progress; the page treats silence as a crash
  const beat = setInterval(() => post({ beat: 1 }), 5000);
  try { await analyzePhoto(data, post); }
  catch (e) { post({ error: e?.message || String(e) }); }
  finally { clearInterval(beat); }
};
