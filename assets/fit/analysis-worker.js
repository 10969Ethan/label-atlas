import { segmentOutfit, readOutfit, classifyImage, SLOT_CATEGORIES } from './vision.js';

self.onmessage = async ({data: {blob, single}}) => {
  const progress = p => self.postMessage({progress:p});
  let bitmap;
  try {
    bitmap = await createImageBitmap(blob, {imageOrientation:'from-image'});
    const seg = single ? null : await segmentOutfit(bitmap, progress);
    const pieces = seg?.pieces.filter(p => SLOT_CATEGORIES[p.slot]) || [];
    if (pieces.length) self.postMessage({isolated:pieces.map(({colors,slot}) => ({colors,slot}))});
    progress({stage:'逐件辨識 · 載入風格模型'});
    if (pieces.length > 1) {
      const res = await readOutfit(blob, pieces, progress);
      self.postMessage({result:{seg,res,outfit:true}});
    } else {
      const piece = pieces[0];
      const res = await classifyImage(piece?.blob || blob, progress, piece ? {category:piece.fixed ? [piece.fixed] : SLOT_CATEGORIES[piece.slot]} : undefined);
      self.postMessage({result:{piece,res,outfit:false}});
    }
  } catch (e) {
    self.postMessage({error:e.message || String(e)});
  } finally { bitmap?.close(); }
};
