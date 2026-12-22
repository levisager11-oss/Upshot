/**
 * Joins the corners that are equal in every attribute. Scenery is put together from loose
 * triangles, so most corners are there three to six times; joined, the graphics chip works each one
 * out once. Quick enough for a chunk while the game runs (a few milliseconds): the bits of all
 * attributes are hashed into an open table.
 */
import * as THREE from 'three';

let table = new Int32Array(0);

export function weld(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const names = Object.keys(geo.attributes);
  const count = geo.getAttribute('position')?.count ?? 0;
  if (geo.index || count < 60) return geo;
  const src = names.map((n) => geo.getAttribute(n) as THREE.BufferAttribute);
  // Only plain floats, one buffer each: everything scenery uses.
  if (src.some((a) => !(a.array instanceof Float32Array) || (a as unknown as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute)) return geo;
  const bits = src.map((a) => new Uint32Array(a.array.buffer, a.array.byteOffset, a.count * a.itemSize));
  const sizes = src.map((a) => a.itemSize);
  // Minus nought and nought are the same corner.
  for (const b of bits) for (let i = 0; i < b.length; i++) if (b[i] === 0x80000000) b[i] = 0;
  let cap = 1024;
  while (cap < count * 2) cap *= 2;
  if (table.length < cap) table = new Int32Array(cap);
  else cap = table.length;
  table.fill(0);
  const mask = cap - 1;
  const index = new Uint32Array(count);
  /** Which corner each kept one came from. */
  const kept = new Uint32Array(count);
  let n = 0;
  for (let i = 0; i < count; i++) {
    let h = 2166136261;
    for (let a = 0; a < bits.length; a++) {
      const size = sizes[a]!;
      const b = bits[a]!;
      for (let k = i * size, e = k + size; k < e; k++) h = Math.imul(h ^ b[k]!, 16777619);
    }
    h ^= h >>> 15;
    let slot = h & mask;
    for (;;) {
      const at = table[slot]!;
      if (at === 0) {
        table[slot] = n + 1;
        kept[n] = i;
        index[i] = n++;
        break;
      }
      const j = kept[at - 1]!;
      let same = true;
      for (let a = 0; a < bits.length && same; a++) {
        const size = sizes[a]!;
        const b = bits[a]!;
        for (let k = 0; k < size; k++) if (b[i * size + k] !== b[j * size + k]) { same = false; break; }
      }
      if (same) {
        index[i] = at - 1;
        break;
      }
      slot = (slot + 1) & mask;
    }
  }
  if (n > count * 0.85) return geo;
  for (let a = 0; a < src.length; a++) {
    const size = sizes[a]!;
    const from = src[a]!.array as Float32Array;
    const to = new Float32Array(n * size);
    for (let v = 0; v < n; v++) for (let k = 0, f = kept[v]! * size, t = v * size; k < size; k++) to[t + k] = from[f + k]!;
    geo.setAttribute(names[a]!, new THREE.BufferAttribute(to, size));
  }
  geo.setIndex(new THREE.BufferAttribute(n < 65536 ? Uint16Array.from(index) : index, 1));
  return geo;
}
