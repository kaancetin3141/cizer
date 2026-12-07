// 3B mesh dışa aktarımı: OBJ ve glTF
import { CizDocument, SolidEntity } from '../document/types';
import { buildSolidMesh } from '../solid/mesh';

export function exportOBJ(doc: CizDocument): string {
  const solids = doc.entities.filter((e): e is SolidEntity => e.type === 'solid');
  if (solids.length === 0) throw new Error('3B katı yok; önce duvar/döşeme veya temel nesne oluşturun');
  const parts: string[] = ['# Çizer OBJ dışa aktarımı', `# ${doc.name}`];
  let vOff = 1;
  let nOff = 1;
  for (const s of solids) {
    const m = buildSolidMesh(s);
    parts.push(`o ${sanitizeName(s.name ?? s.kind)}_${s.id}`);
    for (let i = 0; i < m.positions.length; i += 3) {
      parts.push(`v ${m.positions[i].toFixed(6)} ${m.positions[i + 1].toFixed(6)} ${m.positions[i + 2].toFixed(6)}`);
    }
    for (let i = 0; i < m.normals.length; i += 3) {
      parts.push(`vn ${m.normals[i].toFixed(4)} ${m.normals[i + 1].toFixed(4)} ${m.normals[i + 2].toFixed(4)}`);
    }
    for (let i = 0; i < m.indices.length; i += 3) {
      const a = m.indices[i] + vOff;
      const b = m.indices[i + 1] + vOff;
      const c = m.indices[i + 2] + vOff;
      const na = m.indices[i] + nOff;
      const nb = m.indices[i + 1] + nOff;
      const nc = m.indices[i + 2] + nOff;
      parts.push(`f ${a}//${na} ${b}//${nb} ${c}//${nc}`);
    }
    vOff += m.positions.length / 3;
    nOff += m.normals.length / 3;
  }
  return parts.join('\n') + '\n';
}

function sanitizeName(s: string): string {
  return s.replace(/[^A-Za-z0-9_]/g, '_');
}

function hexToRgbNorm(hex: string): [number, number, number, number] {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, 1];
}

export function exportGLTF(doc: CizDocument): string {
  const solids = doc.entities.filter((e): e is SolidEntity => e.type === 'solid');
  if (solids.length === 0) throw new Error('3B katı yok; önce duvar/döşeme veya temel nesne oluşturun');

  // tüm tamponlar tek binary blob içinde
  const buffers: ArrayBuffer[] = [];
  const views: { buffer: number; byteOffset: number; byteLength: number }[] = [];
  const accessors: {
    bufferView: number;
    componentType: number;
    count: number;
    type: string;
    min?: number[];
    max?: number[];
  }[] = [];

  const addView = (data: ArrayBuffer): number => {
    views.push({ buffer: 0, byteOffset: buffers.reduce((a, b) => a + b.byteLength, 0), byteLength: data.byteLength });
    buffers.push(data);
    return views.length - 1;
  };

  const meshes: { primitives: { attributes: { POSITION: number; NORMAL: number }; indices: number; material: number }[]; name: string }[] = [];
  const materials: { name: string; pbrMetallicRoughness: { baseColorFactor: number[]; metallicFactor: number; roughnessFactor: number } }[] = [];

  const matIndex = new Map<string, number>();
  const matFor = (color: string): number => {
    if (matIndex.has(color)) return matIndex.get(color)!;
    const idx = materials.length;
    materials.push({
      name: `mat_${idx}`,
      pbrMetallicRoughness: { baseColorFactor: hexToRgbNorm(color), metallicFactor: 0, roughnessFactor: 0.85 },
    });
    matIndex.set(color, idx);
    return idx;
  };

  for (const s of solids) {
    const m = buildSolidMesh(s);
    const pos = new Float32Array(m.positions);
    const nrm = new Float32Array(m.normals);
    const idx = new Uint32Array(m.indices);
    // min/max hesapla (POSITION zorunlu)
    const mn = [Infinity, Infinity, Infinity];
    const mx = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < pos.length; i += 3) {
      for (let k = 0; k < 3; k++) {
        mn[k] = Math.min(mn[k], pos[i + k]);
        mx[k] = Math.max(mx[k], pos[i + k]);
      }
    }
    const posView = addView(pos.buffer);
    const nrmView = addView(nrm.buffer);
    const idxView = addView(idx.buffer);
    accessors.push({ bufferView: posView, componentType: 5126, count: pos.length / 3, type: 'VEC3', min: mn, max: mx });
    const posAcc = accessors.length - 1;
    accessors.push({ bufferView: nrmView, componentType: 5126, count: nrm.length / 3, type: 'VEC3' });
    const nrmAcc = accessors.length - 1;
    accessors.push({ bufferView: idxView, componentType: 5125, count: idx.length, type: 'SCALAR' });
    const idxAcc = accessors.length - 1;

    meshes.push({
      name: sanitizeName(s.name ?? s.kind) + '_' + s.id,
      primitives: [{ attributes: { POSITION: posAcc, NORMAL: nrmAcc }, indices: idxAcc, material: matFor(s.color ?? '#b7bfca') }],
    });
  }

  const total = buffers.reduce((a, b) => a + b.byteLength, 0);
  const merged = new Uint8Array(total);
  let off = 0;
  for (const b of buffers) {
    merged.set(new Uint8Array(b), off);
    off += b.byteLength;
  }
  const b64 = base64FromBytes(merged);

  const gltf = {
    asset: { version: '2.0', generator: 'Cizer 0.1' },
    scene: 0,
    scenes: [{ nodes: solids.map((_, i) => i) }],
    nodes: meshes.map((m, i) => ({ mesh: i, name: m.name })),
    meshes,
    materials,
    accessors,
    bufferViews: views,
    buffers: [{ byteLength: total, uri: `data:application/octet-stream;base64,${b64}` }],
  };
  return JSON.stringify(gltf);
}

function base64FromBytes(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + chunk)) as unknown as number[]);
  }
  return btoa(binary);
}
