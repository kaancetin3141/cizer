// Hit-test: nokta ile varlık yakınlığı, seçim/silme için
import { angleInArc, CizDocument, Entity, SolidEntity } from '../document/types';
import { entityBBox, pointInPolygon, bboxContains } from './geom';
import { angleOf, angleNorm, dist, distToSegment, sub, v, Vec2 } from './vec2';

/** Bir varlığa en yakın geometrik mesafe (içindeyse 0) */
export function hitDistance(e: Entity, p: Vec2): number {
  switch (e.type) {
    case 'line':
      return distToSegment(p, e.start, e.end);
    case 'polyline': {
      let m = Infinity;
      const n = e.points.length;
      const last = e.closed ? n : n - 1;
      for (let i = 0; i < last; i++) {
        m = Math.min(m, distToSegment(p, e.points[i], e.points[(i + 1) % n]));
      }
      return m;
    }
    case 'circle':
      return Math.abs(dist(p, e.center) - e.radius);
    case 'arc': {
      const d = Math.abs(dist(p, e.center) - e.radius);
      if (d > 1e9) return d;
      const ang = angleOf(sub(p, e.center));
      if (angleInArc(ang, e.start, e.end)) return d;
      const p1 = v(e.center.x + Math.cos(e.start) * e.radius, e.center.y + Math.sin(e.start) * e.radius);
      const p2 = v(e.center.x + Math.cos(e.end) * e.radius, e.center.y + Math.sin(e.end) * e.radius);
      return Math.min(dist(p, p1), dist(p, p2));
    }
    case 'text': {
      const w = e.height * 0.62 * Math.max(1, e.value.length);
      const c = Math.cos(-e.rotation);
      const s = Math.sin(-e.rotation);
      const d = sub(p, e.position);
      const lx = d.x * c - d.y * s;
      const ly = d.x * s + d.y * c;
      if (lx >= -e.height * 0.3 && lx <= w + e.height * 0.3 && ly >= -e.height * 0.3 && ly <= e.height * 1.2) return 0;
      const dx = Math.min(Math.abs(lx), Math.abs(lx - w));
      const dy = Math.min(Math.abs(ly), Math.abs(ly - e.height));
      return Math.hypot(dx, dy);
    }
    case 'dimLinear': {
      const dir = sub(e.b, e.a);
      const l = Math.hypot(dir.x, dir.y);
      if (l < 1e-9) return distToSegment(p, e.a, e.b);
      const n = v(-dir.y / l, dir.x / l);
      const a2 = v(e.a.x + n.x * e.offset, e.a.y + n.y * e.offset);
      const b2 = v(e.b.x + n.x * e.offset, e.b.y + n.y * e.offset);
      return Math.min(
        distToSegment(p, a2, b2),
        distToSegment(p, e.a, a2),
        distToSegment(p, e.b, b2),
      );
    }
    case 'dimAngular': {
      const r = Math.abs(dist(p, e.vertex) - e.radius);
      const a1 = angleOf(sub(e.a, e.vertex));
      const a2 = angleOf(sub(e.b, e.vertex));
      const ang = angleOf(sub(p, e.vertex));
      const sweep = angleNorm(a2 - a1);
      const inArc = angleNorm(ang - a1) <= sweep;
      if (inArc && r < e.radius * 0.5) return r;
      return Math.min(distToSegment(p, e.vertex, e.a), distToSegment(p, e.vertex, e.b));
    }
    case 'solid':
      return solidHitDistance(e, p);
  }
}

function solidHitDistance(e: SolidEntity, p: Vec2): number {
  if (e.kind === 'wall' && e.path) {
    const half = (e.thickness ?? 0) / 2;
    let m = Infinity;
    const n = e.path.length;
    const last = e.closedPath ? n : n - 1;
    for (let i = 0; i < last; i++) {
      m = Math.min(m, distToSegment(p, e.path[i], e.path[(i + 1) % n]));
    }
    return Math.max(0, m - half);
  }
  const outline = e.outline ?? [];
  if (outline.length < 3) return Infinity;
  if (pointInPolygon(p, outline)) return 0;
  let m = Infinity;
  for (let i = 0; i < outline.length; i++) {
    m = Math.min(m, distToSegment(p, outline[i], outline[(i + 1) % outline.length]));
  }
  return m;
}

export interface PickOptions {
  /** yalnızca görünür katmanlar */
  visibleOnly?: boolean;
  /** kilitli katmanları hariç tut */
  excludeLocked?: boolean;
}

/** Verilen noktaya en yakın varlığı bulur; bulamazsa null */
export function pickEntity(doc: CizDocument, p: Vec2, tol: number, opts: PickOptions = {}): Entity | null {
  let best: Entity | null = null;
  let bestD = Infinity;
  let bestArea = Infinity;
  for (const e of doc.entities) {
    const layer = doc.layers.find((l) => l.id === e.layerId);
    if (opts.visibleOnly !== false && layer && !layer.visible) continue;
    if (opts.excludeLocked && layer?.locked) continue;
    const bb = entityBBox(e);
    if (!bboxContains(bb, p, tol + Math.max(bb.max.x - bb.min.x, bb.max.y - bb.min.y))) continue;
    let d = hitDistance(e, p);
    if (d > tol) continue;
    // Katının içine tıklamak en zayıf eşleşmedir: döşeme, üstündeki nesneleri örtmesin
    if (e.type === 'solid' && d === 0) d = tol;
    const area = (bb.max.x - bb.min.x) * (bb.max.y - bb.min.y);
    if (d < bestD || (d === bestD && area < bestArea)) {
      best = e;
      bestD = d;
      bestArea = area;
    }
  }
  return best;
}

/** Pencere/kesişim seçimi: içine alan veya kutusu kesişen varlıklar */
export function selectInRect(doc: CizDocument, a: Vec2, b: Vec2, crossing: boolean): string[] {
  const min = v(Math.min(a.x, b.x), Math.min(a.y, b.y));
  const max = v(Math.max(a.x, b.x), Math.max(a.y, b.y));
  const rect = { min, max };
  const ids: string[] = [];
  for (const e of doc.entities) {
    const layer = doc.layers.find((l) => l.id === e.layerId);
    if (layer && !layer.visible) continue;
    if (layer?.locked) continue;
    const bb = entityBBox(e);
    if (crossing) {
      if (bb.min.x <= max.x && bb.max.x >= min.x && bb.min.y <= max.y && bb.max.y >= min.y) ids.push(e.id);
    } else {
      if (bb.min.x >= min.x && bb.max.x <= max.x && bb.min.y >= min.y && bb.max.y <= max.y) ids.push(e.id);
    }
  }
  return ids;
}
