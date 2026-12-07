// Snap (yakalama) motoru: uç, orta, merkez, kesişim, ızgara
import {
  arcEndPoint, arcStartPoint, CizDocument, Entity, getLayer,
} from '../document/types';
import { bboxContains, entityBBox, intersectEntities } from '../geometry/geom';
import { angleOf, dist, sub, Vec2 } from '../geometry/vec2';

export type SnapKind = 'endpoint' | 'midpoint' | 'center' | 'intersection' | 'grid' | 'quadrant';

export interface SnapResult {
  point: Vec2;
  kind: SnapKind;
}

export interface SnapSettings {
  endpoint: boolean;
  midpoint: boolean;
  center: boolean;
  intersection: boolean;
  grid: boolean;
}

export interface SnapQuery {
  raw: Vec2;
  tol: number; // dünya biriminde tolerans
  settings: SnapSettings;
  gridSpacing: number;
  /** ızgara snap'i varlık snap'lerinden sonra mı denensin (varsayılan evet) */
  allowGrid?: boolean;
}

function collectCandidates(doc: CizDocument, q: SnapQuery): SnapResult[] {
  const out: SnapResult[] = [];
  const near: Entity[] = [];
  for (const e of doc.entities) {
    const layer = getLayer(doc, e.layerId);
    if (layer && !layer.visible) continue;
    const bb = entityBBox(e);
    if (!bboxContains(bb, q.raw, q.tol + Math.max(bb.max.x - bb.min.x, bb.max.y - bb.min.y))) continue;
    near.push(e);
    // uç noktalar
    if (q.settings.endpoint) {
      if (e.type === 'line') {
        out.push({ point: e.start, kind: 'endpoint' }, { point: e.end, kind: 'endpoint' });
      } else if (e.type === 'polyline') {
        for (const p of e.points) out.push({ point: p, kind: 'endpoint' });
      } else if (e.type === 'arc') {
        out.push({ point: arcStartPoint(e), kind: 'endpoint' }, { point: arcEndPoint(e), kind: 'endpoint' });
      } else if (e.type === 'dimLinear') {
        out.push({ point: e.a, kind: 'endpoint' }, { point: e.b, kind: 'endpoint' });
      }
    }
    // orta noktalar
    if (q.settings.midpoint) {
      if (e.type === 'line') {
        out.push({ point: { x: (e.start.x + e.end.x) / 2, y: (e.start.y + e.end.y) / 2 }, kind: 'midpoint' });
      } else if (e.type === 'polyline') {
        for (let i = 0; i + 1 < e.points.length; i++) {
          out.push({
            point: { x: (e.points[i].x + e.points[i + 1].x) / 2, y: (e.points[i].y + e.points[i + 1].y) / 2 },
            kind: 'midpoint',
          });
        }
        if (e.closed && e.points.length > 2) {
          const a = e.points[e.points.length - 1];
          const b = e.points[0];
          out.push({ point: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, kind: 'midpoint' });
        }
      }
    }
    // merkezler
    if (q.settings.center) {
      if (e.type === 'circle' || e.type === 'arc') {
        out.push({ point: e.center, kind: 'center' });
      }
    }
    // çeyrek noktalar (daire)
    if (q.settings.endpoint && e.type === 'circle') {
      for (let k = 0; k < 4; k++) {
        const a = (k * Math.PI) / 2;
        out.push({ point: { x: e.center.x + Math.cos(a) * e.radius, y: e.center.y + Math.sin(a) * e.radius }, kind: 'quadrant' });
      }
    }
  }

  // kesişimler (yakın varlık çiftleri)
  if (q.settings.intersection && near.length > 1) {
    for (let i = 0; i < near.length; i++) {
      for (let j = i + 1; j < near.length; j++) {
        if (near[i].type === 'text' || near[j].type === 'text') continue;
        for (const p of intersectEntities(near[i], near[j])) {
          out.push({ point: p, kind: 'intersection' });
        }
      }
    }
  }
  return out;
}

/** En iyi snap sonucunu bulur; yoksa null */
export function computeSnap(doc: CizDocument, q: SnapQuery): SnapResult | null {
  let best: SnapResult | null = null;
  let bestD = Infinity;
  for (const c of collectCandidates(doc, q)) {
    const d = dist(c.point, q.raw);
    if (d <= q.tol && d < bestD) {
      best = c;
      bestD = d;
    }
  }
  if (best) return best;
  if (q.allowGrid !== false && q.settings.grid && q.gridSpacing > 0) {
    const s = q.gridSpacing;
    const p: Vec2 = { x: Math.round(q.raw.x / s) * s, y: Math.round(q.raw.y / s) * s };
    const d = dist(p, q.raw);
    if (d <= Math.max(q.tol, s * 0.35)) {
      return { point: p, kind: 'grid' };
    }
  }
  return null;
}

/** Açı yardımcıları (döndürme araçları için) */
export const snapAngle15 = (rad: number): number => Math.round(rad / (Math.PI / 12)) * (Math.PI / 12);

export function angleToPoint(center: Vec2, p: Vec2): number {
  return angleOf(sub(p, center));
}
