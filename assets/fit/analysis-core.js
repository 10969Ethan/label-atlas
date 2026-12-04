// The garment-reading steps, shared by the analysis worker and the main-thread fallback
// (browsers that cannot start a module worker, e.g. older iPhones).
import { segmentOutfit, readOutfit, classifyImage, SLOT_CATEGORIES, setLowMemory, unloadSegmenter } from './vision.js';

async function decode(blob) {
  try { return await createImageBitmap(blob, { imageOrientation: 'from-image' }); }
  catch { try { return await createImageBitmap(blob); } catch {} }
  // last resort on a main thread: an <img>
  if (typeof Image !== 'undefined') {
    const u = URL.createObjectURL(blob);
    try { return await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = u; }); }
    finally { setTimeout(() => URL.revokeObjectURL(u), 0); }
  }
  throw Error('照片無法解碼');
}

// post({progress} | {isolated} | {result}); throws on failure
export async function analyzePhoto({ blob, single, lowMem }, post) {
  setLowMemory(!!lowMem);
  const progress = p => post({ progress: p });
  let bitmap = await decode(blob);
  try {
    const seg = single ? null : await segmentOutfit(bitmap, progress);
    bitmap.close?.(); bitmap = null;
    // on phones the two models do not fit in memory together: free the parser before CLIP loads
    if (lowMem) await unloadSegmenter();
    const pieces = seg?.pieces.filter(p => SLOT_CATEGORIES[p.slot]) || [];
    if (pieces.length) post({ isolated: pieces.map(({ colors, slot }) => ({ colors, slot })) });
    progress({ stage: '逐件辨識 · 載入風格模型' });
    if (pieces.length > 1) {
      const res = await readOutfit(blob, pieces, progress);
      post({ result: { seg, res, outfit: true } });
    } else {
      const piece = pieces[0];
      const res = await classifyImage(piece?.blob || blob, progress, piece ? { category: piece.fixed ? [piece.fixed] : SLOT_CATEGORIES[piece.slot] } : undefined);
      post({ result: { piece, res, outfit: false } });
    }
  } finally { bitmap?.close?.(); }
}
