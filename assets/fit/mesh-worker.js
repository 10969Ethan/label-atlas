// Builds mannequin / garment meshes off the main thread.
import { garmentMesh, bodyMesh } from './mesh-jobs.js';

self.onmessage = async e => {
  const { id, job } = e.data;
  try {
    const out = job.kind === 'body' ? bodyMesh(job) : await garmentMesh(job);
    const transfer = [out.positions.buffer, out.normals.buffer, out.indices.buffer];
    if (out.colors) transfer.push(out.colors.buffer);
    if (out.tuck) transfer.push(out.tuck.idx.buffer, out.tuck.pos.buffer);
    self.postMessage({ id, out }, transfer);
  } catch (err) {
    self.postMessage({ id, error: String((err && err.message) || err) });
  }
};
