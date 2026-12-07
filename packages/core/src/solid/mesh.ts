// 3B mesh üretimi: duvar (süpürme), poligon ekstrüzyon, silindir, prizma
// Çıktı THREE koordinat düzenindedir: x = dünya.x, y = yükseklik, z = -dünya.y
import { Vec2, add, mul, norm, perp, sub, v } from '../geometry/vec2';
import { SolidEntity } from '../document/types';
import { ensureCCW } from '../document/ops';
import { triangulatePolygon } from '../geometry/geom';

export interface SolidMesh {
  positions: number[];
  normals: number[];
  indices: number[];
}

export function emptyMesh(): SolidMesh {
  return { positions: [], normals: [], indices: [] };
}

function quad(m: SolidMesh, p0: Vec3, p1: Vec3, p2: Vec3, p3: Vec3, n: Vec3): void {
  const base = m.positions.length / 3;
  for (const p of [p0, p1, p2, p3]) {
    m.positions.push(p[0], p[1], p[2]);
    m.normals.push(n[0], n[1], n[2]);
  }
  m.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
}

type Vec3 = [number, number, number];

/** Dünya (x,y) + yükseklik -> THREE (x, y=dikey, z) */
const w3 = (x: number, z: number, y: number): Vec3 => [x, y, -z];

function addExtrudedBox(
  m: SolidMesh,
  corners: [Vec2, Vec2, Vec2, Vec2], // CCW plan köşeleri
  baseZ: number,
  height: number,
): void {
  const top = baseZ + height;
  // yan yüzler (her kenar için)
  for (let i = 0; i < 4; i++) {
    const a = corners[i];
    const b = corners[(i + 1) % 4];
    const d = sub(b, a);
    const nOut = norm(v(d.y, -d.x)); // CCW poligonda dışa doğru
    const n: Vec3 = [nOut.x, 0, -nOut.y];
    quad(m, w3(a.x, a.y, baseZ), w3(b.x, b.y, baseZ), w3(b.x, b.y, top), w3(a.x, a.y, top), n);
  }
  // üst ve alt yüzler (üçgenleme; 4 köşeli)
  const topIdx: [Vec2, Vec2, Vec2] = [corners[0], corners[1], corners[2]];
  const topIdx2: [Vec2, Vec2, Vec2] = [corners[0], corners[2], corners[3]];
  for (const tri of [topIdx, topIdx2]) {
    quad(m, w3(tri[0].x, tri[0].y, top), w3(tri[1].x, tri[1].y, top), w3(tri[2].x, tri[2].y, top), w3(tri[2].x, tri[2].y, top), [0, 1, 0]);
    quad(m, w3(tri[0].x, tri[0].y, baseZ), w3(tri[2].x, tri[2].y, baseZ), w3(tri[1].x, tri[1].y, baseZ), w3(tri[2].x, tri[2].y, baseZ), [0, -1, 0]);
  }
}

function addPolygonTopBottom(m: SolidMesh, outline: Vec2[], baseZ: number, height: number): void {
  const top = baseZ + height;
  const tris = triangulatePolygon(outline);
  const up: Vec3 = [0, 1, 0];
  const down: Vec3 = [0, -1, 0];
  for (const [i0, i1, i2] of tris) {
    const a = outline[i0];
    const b = outline[i1];
    const c = outline[i2];
    quad(m, w3(a.x, a.y, top), w3(b.x, b.y, top), w3(c.x, c.y, top), w3(c.x, c.y, top), up);
    quad(m, w3(a.x, a.y, baseZ), w3(c.x, c.y, baseZ), w3(b.x, b.y, baseZ), w3(c.x, c.y, baseZ), down);
  }
}

/** Kapalı poligonu (CCW) ekstrüde eder: yan yüzler + üst/alt kapaklar */
export function extrudeOutline(m: SolidMesh, outlineSrc: Vec2[], baseZ: number, height: number): void {
  const outline = ensureCCW(outlineSrc);
  const n = outline.length;
  if (n < 3) return;
  const top = baseZ + height;
  for (let i = 0; i < n; i++) {
    const a = outline[i];
    const b = outline[(i + 1) % n];
    const d = sub(b, a);
    const nOut = norm(v(d.y, -d.x));
    const nrm: Vec3 = [nOut.x, 0, -nOut.y];
    quad(m, w3(a.x, a.y, baseZ), w3(b.x, b.y, baseZ), w3(b.x, b.y, top), w3(a.x, a.y, top), nrm);
  }
  addPolygonTopBottom(m, outline, baseZ, height);
}

/** Duvar: yol (path) boyunca kalınlıkla süpürülen kutular + köşe dolguları */
export function buildWallMesh(s: SolidEntity): SolidMesh {
  const m = emptyMesh();
  const path = s.path ?? [];
  const t = s.thickness ?? 0.25;
  const closed = !!s.closedPath;
  const h = s.height;
  const bz = s.baseZ;
  if (path.length < 2) return m;

  const segs: [Vec2, Vec2][] = [];
  for (let i = 0; i + 1 < path.length; i++) segs.push([path[i], path[i + 1]]);
  if (closed && path.length > 2) segs.push([path[path.length - 1], path[0]]);

  for (const [a, b] of segs) {
    const d = sub(b, a);
    const L = Math.hypot(d.x, d.y);
    if (L < 1e-9) continue;
    const nd = norm(d);
    const half = mul(perp(nd), t / 2);
    const corners: [Vec2, Vec2, Vec2, Vec2] = [
      add(a, half),
      add(b, half),
      add(b, mul(half, -1)),
      add(a, mul(half, -1)),
    ];
    addExtrudedBox(m, corners, bz, h);
  }

  // köşe dolguları: köşe noktasında t x t kare
  for (const p of path) {
    const h2 = t / 2;
    const corners: [Vec2, Vec2, Vec2, Vec2] = [
      v(p.x - h2, p.y - h2),
      v(p.x + h2, p.y - h2),
      v(p.x + h2, p.y + h2),
      v(p.x - h2, p.y + h2),
    ];
    addExtrudedBox(m, corners, bz, h);
  }
  return m;
}

/** Katı varlığın mesh'ini üretir */
export function buildSolidMesh(s: SolidEntity): SolidMesh {
  if (s.kind === 'wall') return buildWallMesh(s);
  const m = emptyMesh();
  extrudeOutline(m, s.outline ?? [], s.baseZ, s.height);
  return m;
}

/** Daireyi poligona çevirir (silindir tabanı için) */
export function circlePolygon(center: Vec2, radius: number, segments = 24): Vec2[] {
  const pts: Vec2[] = [];
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    pts.push(add(center, v(Math.cos(a) * radius, Math.sin(a) * radius)));
  }
  return pts;
}

/** Düzgün n-gen (prizma tabanı) */
export function regularPolygon(center: Vec2, radius: number, sides: number): Vec2[] {
  const n = Math.max(3, Math.round(sides));
  return circlePolygon(center, radius, n);
}

/** Katı varlıkların içerik kutusu (3B kamera için) */
export function solidsBBox3D(solids: SolidEntity[]): { min: [number, number, number]; max: [number, number, number] } | null {
  let min: [number, number, number] | null = null;
  let max: [number, number, number] | null = null;
  for (const s of solids) {
    const pts = s.kind === 'wall' ? s.path ?? [] : s.outline ?? [];
    for (const p of pts) {
      const x = p.x;
      const z = -p.y;
      const y0 = s.baseZ;
      const y1 = s.baseZ + s.height;
      const t = s.thickness ?? 0;
      const pad = s.kind === 'wall' ? t / 2 : 0;
      const lo: [number, number, number] = [x - pad, y0, z - pad];
      const hi: [number, number, number] = [x + pad, y1, z + pad];
      if (!min) min = [...lo] as [number, number, number];
      if (!max) max = [...hi] as [number, number, number];
      for (let k = 0; k < 3; k++) {
        min[k] = Math.min(min[k], lo[k]);
        max[k] = Math.max(max[k], hi[k]);
      }
    }
  }
  if (!min || !max) return null;
  return { min, max };
}
