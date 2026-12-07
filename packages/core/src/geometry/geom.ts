// Geometri yardımcıları: kesişimler, kutu (bbox), poligon işlemleri
import {
  add, angleCCW, angleOf, angleNorm, cross, dist, dot, mul, norm, perp, sub, v, Vec2,
} from './vec2';
import { angleInArc } from '../document/types';
import {
  ArcEntity, CircleEntity, CizDocument, Entity, LineEntity, PolylineEntity, TextEntity,
  DimLinearEntity, DimAngularEntity, SolidEntity,
} from '../document/types';

export interface BBox {
  min: Vec2;
  max: Vec2;
}

export const bboxOfPoints = (pts: Vec2[]): BBox => {
  if (pts.length === 0) return { min: v(0, 0), max: v(0, 0) };
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { min: v(minX, minY), max: v(maxX, maxY) };
};

export const bboxUnion = (a: BBox | null, b: BBox | null): BBox | null => {
  if (!a) return b;
  if (!b) return a;
  return {
    min: v(Math.min(a.min.x, b.min.x), Math.min(a.min.y, b.min.y)),
    max: v(Math.max(a.max.x, b.max.x), Math.max(a.max.y, b.max.y)),
  };
};

export const bboxContains = (bb: BBox, p: Vec2, eps = 0): boolean =>
  p.x >= bb.min.x - eps && p.x <= bb.max.x + eps && p.y >= bb.min.y - eps && p.y <= bb.max.y + eps;

export const bboxIntersects = (a: BBox, b: BBox): boolean =>
  a.min.x <= b.max.x && a.max.x >= b.min.x && a.min.y <= b.max.y && a.max.y >= b.min.y;

/** ---------- Kesişimler ---------- */

export interface SegIntersect {
  point: Vec2;
  t: number; // ab üzerinde param 0..1
  u: number; // cd üzerinde param 0..1
}

export function segmentIntersect(a: Vec2, b: Vec2, c: Vec2, d: Vec2): SegIntersect | null {
  const ab = sub(b, a);
  const cd = sub(d, c);
  const den = cross(ab, cd);
  if (Math.abs(den) < 1e-12) return null;
  const ac = sub(c, a);
  const t = cross(ac, cd) / den;
  const u = cross(ac, ab) / den;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return { point: add(a, mul(ab, t)), t, u };
}

/** Doğru (sonsuz) ile doğru kesişimi; paralel ise null */
export function lineIntersect(a: Vec2, b: Vec2, c: Vec2, d: Vec2): Vec2 | null {
  const ab = sub(b, a);
  const cd = sub(d, c);
  const den = cross(ab, cd);
  if (Math.abs(den) < 1e-12) return null;
  const ac = sub(c, a);
  const t = cross(ac, cd) / den;
  return add(a, mul(ab, t));
}

/** Doğru-daire kesişimi: [a,b] parçası ile c merkezli r yarıçaplı daire */
export function lineCircleIntersect(a: Vec2, b: Vec2, c: Vec2, r: number): Vec2[] {
  const ab = sub(b, a);
  const l2 = dot(ab, ab);
  if (l2 < 1e-12) return [];
  const ac = sub(c, a);
  const proj = dot(ac, ab) / l2;
  const per = sub(ac, mul(ab, proj));
  const per2 = dot(per, per);
  const r2 = r * r;
  if (per2 > r2) return [];
  const h = Math.sqrt(Math.max(0, r2 - per2)); // dünya biriminde yarım kiriş
  const tDelta = h / Math.sqrt(l2); // parametre aralığına çevir
  const out: Vec2[] = [];
  for (const t of [proj - tDelta, proj + tDelta]) {
    if (t >= 0 && t <= 1) out.push(add(a, mul(ab, t)));
  }
  return out;
}

export function circleCircleIntersect(c1: Vec2, r1: number, c2: Vec2, r2: number): Vec2[] {
  const d = dist(c1, c2);
  if (d < 1e-12 || d > r1 + r2 || d < Math.abs(r1 - r2)) return [];
  const a = (r1 * r1 - r2 * r2 + d * d) / (2 * d);
  const h2 = r1 * r1 - a * a;
  if (h2 < 0) return [];
  const h = Math.sqrt(h2);
  const m = add(c1, mul(sub(c2, c1), a / d));
  const dir = norm(sub(c2, c1));
  const nrm = perp(dir);
  const out = [add(m, mul(nrm, h))];
  if (h > 1e-9) out.push(add(m, mul(nrm, -h)));
  return out;
}

/** 3 noktadan çember merkezi (çevrel çember); doğrusalsa null */
export function circumcenter(a: Vec2, b: Vec2, c: Vec2): Vec2 | null {
  const d = 2 * (a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y));
  if (Math.abs(d) < 1e-12) return null;
  const a2 = a.x * a.x + a.y * a.y;
  const b2 = b.x * b.x + b.y * b.y;
  const c2 = c.x * c.x + c.y * c.y;
  return v(
    (a2 * (b.y - c.y) + b2 * (c.y - a.y) + c2 * (a.y - b.y)) / d,
    (a2 * (c.x - b.x) + b2 * (a.x - c.x) + c2 * (b.x - a.x)) / d,
  );
}

/** 3 noktadan yay (start, on-arc, end) */
export function arcFrom3Points(p1: Vec2, p2: Vec2, p3: Vec2): ArcEntity | null {
  const c = circumcenter(p1, p2, p3);
  if (!c) return null;
  const r = dist(c, p1);
  const a1 = angleOf(sub(p1, c));
  const a2 = angleOf(sub(p2, c));
  const a3 = angleOf(sub(p3, c));
  // p2, p1 -> p3 CCW taramasının içinde mi?
  const sweep13 = angleCCW(a1, a3);
  const inSweep = angleCCW(a1, a2) <= sweep13;
  const start = inSweep ? a1 : a3;
  const end = inSweep ? a3 : a1;
  return { type: 'arc', id: '', layerId: '', center: c, radius: r, start, end };
}

/** ---------- Poligon ---------- */

export function polygonArea(pts: Vec2[]): number {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % pts.length];
    a += cross(p, q);
  }
  return a / 2;
}

export function pointInPolygon(p: Vec2, pts: Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i];
    const b = pts[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}

/** Kulak kesme (ear clipping) üçgenleme; dışa doğru CCW yönü garanti edilir */
export function triangulatePolygon(pts: Vec2[]): [number, number, number][] {
  const n = pts.length;
  if (n < 3) return [];
  const points = pts.map((p) => ({ ...p }));
  if (polygonArea(points) < 0) points.reverse();
  const idx: number[] = points.map((_, i) => i);
  const tris: [number, number, number][] = [];
  const area2 = (a: Vec2, b: Vec2, c: Vec2) => cross(sub(b, a), sub(c, a));
  let guard = 0;
  while (idx.length > 3 && guard++ < 10000) {
    let earFound = false;
    for (let i = 0; i < idx.length; i++) {
      const i0 = idx[(i + idx.length - 1) % idx.length];
      const i1 = idx[i];
      const i2 = idx[(i + 1) % idx.length];
      const a = points[i0];
      const b = points[i1];
      const c = points[i2];
      if (area2(a, b, c) <= 1e-12) continue;
      let ok = true;
      for (const j of idx) {
        if (j === i0 || j === i1 || j === i2) continue;
        if (pointInPolygon(points[j], [a, b, c])) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;
      tris.push([i0, i1, i2]);
      idx.splice(i, 1);
      earFound = true;
      break;
    }
    if (!earFound) break; // bozuk poligon: kalan üçgenle bitir
  }
  if (idx.length === 3) tris.push([idx[0], idx[1], idx[2]]);
  return tris;
}

/** ---------- Varlık geometrisi erişimi ---------- */

/** Varlığın polyline benzeri segment listesi (snap, kesişim, trim için) */
export function entitySegments(e: Entity): [Vec2, Vec2][] {
  switch (e.type) {
    case 'line':
      return [[e.start, e.end]];
    case 'polyline': {
      const segs: [Vec2, Vec2][] = [];
      for (let i = 0; i + 1 < e.points.length; i++) segs.push([e.points[i], e.points[i + 1]]);
      if (e.closed && e.points.length > 2) segs.push([e.points[e.points.length - 1], e.points[0]]);
      return segs;
    }
    case 'circle':
    case 'arc':
      return [];
    case 'dimLinear':
      return [[e.a, e.b]];
    case 'solid':
      return e.path ? e.path.slice(0, -1).map((p, i) => [p, e.path![i + 1]] as [Vec2, Vec2]) : [];
    default:
      return [];
  }
}

/** Bir varlıkla doğru parçasının kesişim noktaları */
export function intersectSegmentEntity(a: Vec2, b: Vec2, e: Entity): Vec2[] {
  const out: Vec2[] = [];
  for (const [s, t] of entitySegments(e)) {
    const hit = segmentIntersect(a, b, s, t);
    if (hit) out.push(hit.point);
  }
  if (e.type === 'circle' || e.type === 'arc') {
    const pts = lineCircleIntersect(a, b, e.center, e.radius);
    for (const p of pts) {
      if (e.type === 'circle' || angleInArc(angleOf(sub(p, e.center)), e.start, e.end)) out.push(p);
    }
  }
  return out;
}

/** İki varlığın tüm kesişim noktaları */
export function intersectEntities(e1: Entity, e2: Entity): Vec2[] {
  const out: Vec2[] = [];
  for (const [a, b] of entitySegments(e1)) {
    out.push(...intersectSegmentEntity(a, b, e2));
  }
  if (e1.type === 'circle' || e1.type === 'arc') {
    for (const [c, d] of entitySegments(e2)) {
      const pts = lineCircleIntersect(c, d, e1.center, e1.radius);
      for (const p of pts) {
        if (e1.type === 'circle' || angleInArc(angleOf(sub(p, e1.center)), e1.start, e1.end)) out.push(p);
      }
    }
    if (e2.type === 'circle' || e2.type === 'arc') {
      for (const p of circleCircleIntersect(e1.center, e1.radius, e2.center, e2.radius)) {
        const ok1 = e1.type === 'circle' || angleInArc(angleOf(sub(p, e1.center)), e1.start, e1.end);
        const ok2 = e2.type === 'circle' || angleInArc(angleOf(sub(p, e2.center)), e2.start, e2.end);
        if (ok1 && ok2) out.push(p);
      }
    }
  }
  return out;
}

/** ---------- BBox hesapları ---------- */

export function textWidth(t: TextEntity): number {
  return t.height * 0.62 * Math.max(1, t.value.length);
}

function arcBBox(a: ArcEntity): BBox {
  const pts: Vec2[] = [
    add(a.center, v(Math.cos(a.start) * a.radius, Math.sin(a.start) * a.radius)),
    add(a.center, v(Math.cos(a.end) * a.radius, Math.sin(a.end) * a.radius)),
  ];
  for (let k = 0; k < 4; k++) {
    const ang = (k * Math.PI) / 2;
    if (angleInArc(ang, a.start, a.end)) pts.push(add(a.center, v(Math.cos(ang) * a.radius, Math.sin(ang) * a.radius)));
  }
  return bboxOfPoints(pts);
}

export function entityBBox(e: Entity): BBox {
  switch (e.type) {
    case 'line':
      return bboxOfPoints([e.start, e.end]);
    case 'polyline':
      return bboxOfPoints(e.points);
    case 'circle':
      return { min: v(e.center.x - e.radius, e.center.y - e.radius), max: v(e.center.x + e.radius, e.center.y + e.radius) };
    case 'arc':
      return arcBBox(e);
    case 'text': {
      const w = textWidth(e);
      const c = Math.cos(e.rotation);
      const s = Math.sin(e.rotation);
      const corners = [v(0, 0.9 * e.height), v(w, 0.9 * e.height), v(0, -0.3 * e.height), v(w, -0.3 * e.height)];
      return bboxOfPoints(corners.map((p) => v(e.position.x + p.x * c - p.y * s, e.position.y + p.x * s + p.y * c)));
    }
    case 'dimLinear': {
      const d = norm(sub(e.b, e.a));
      const n = perp(d);
      const o = mul(n, e.offset);
      return bboxOfPoints([e.a, e.b, add(e.a, o), add(e.b, o)]);
    }
    case 'dimAngular':
      return bboxOfPoints([e.vertex, e.a, e.b]);
    case 'solid': {
      if (e.path) {
        const half = (e.thickness ?? 0) / 2;
        return bboxOfPoints(e.path.map((p) => v(p.x - half, p.y - half))).min
          ? {
              min: v(Math.min(...e.path.map((p) => p.x - half)), Math.min(...e.path.map((p) => p.y - half))),
              max: v(Math.max(...e.path.map((p) => p.x + half)), Math.max(...e.path.map((p) => p.y + half))),
            }
          : bboxOfPoints(e.path);
      }
      return bboxOfPoints(e.outline ?? []);
    }
  }
}

export function docBBox(doc: CizDocument): BBox | null {
  let bb: BBox | null = null;
  for (const e of doc.entities) {
    const layer = doc.layers.find((l) => l.id === e.layerId);
    if (layer && !layer.visible) continue;
    bb = bboxUnion(bb, entityBBox(e));
  }
  return bb;
}

/** Açı normalize yardımı (dxf dışa aktarım için derece) */
export const radToDeg = (rad: number): number => (angleNorm(rad) * 180) / Math.PI;
