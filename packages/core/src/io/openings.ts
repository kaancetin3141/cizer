// Kapı ve pencere boşlukları: kitaplık parçasının duvar üzerinde kapladığı aralık.
import { CizDocument, Entity, SolidEntity, metersToUnit } from '../document/types';
import { Vec2, add, dist, distToSegment, dot, mul, norm, sub, v } from '../geometry/vec2';

/** Metre cinsinden boşluk yükseklikleri; 0 yazılan tür düşülmez */
export interface OpeningHeights {
  door: number;
  window: number;
}
export const DEFAULT_OPENINGS: OpeningHeights = { door: 2.1, window: 1.2 };

interface Opening {
  a: Vec2;
  b: Vec2;
  kind: keyof OpeningHeights;
}

function openingOf(e: Entity, entities: Entity[], eps: number): Opening | null {
  if (e.itemId === 'pencere' && e.type === 'polyline' && e.points.length === 4) {
    const [p0, p1, p2, p3] = e.points;
    return { a: mul(add(p0, p3), 0.5), b: mul(add(p1, p2), 0.5), kind: 'window' };
  }
  if ((e.itemId === 'kapi' || e.itemId === 'kapi2') && e.type === 'line') {
    // Kanat çizgisi menteşeden açık uca gider; boşluğun yönünü süpürme yayının öteki ucu verir
    const r = dist(e.start, e.end);
    for (const arc of entities) {
      if (arc.type !== 'arc' || dist(arc.center, e.start) > eps || Math.abs(arc.radius - r) > eps) continue;
      const ends = [arc.start, arc.end].map((t) => v(arc.center.x + Math.cos(t) * r, arc.center.y + Math.sin(t) * r));
      const far = dist(ends[0], e.end) > dist(ends[1], e.end) ? ends[0] : ends[1];
      return { a: e.start, b: e.itemId === 'kapi2' ? add(e.start, mul(sub(far, e.start), 2)) : far, kind: 'door' };
    }
  }
  return null;
}

/**
 * Duvardan düşülecek boşluk (m², tek yüz) ve hacim (m³). Yalnız duvarın üstüne gelen uzunluk sayılır:
 * duvar kapıda zaten kesilmişse boşluk ikinci kez düşülmez.
 */
export function wallOpenings(
  doc: CizDocument, visible: Entity[], heights: OpeningHeights,
): { area: number; volume: number } {
  const m = metersToUnit(1, doc.units);
  const eps = 0.01 * m;
  const openings = visible.flatMap((e) => openingOf(e, visible, eps) ?? []);
  let area = 0;
  let volume = 0;
  const walls = visible.filter((e): e is SolidEntity => e.type === 'solid' && e.kind === 'wall');
  for (const w of openings.length ? walls : []) {
    const path = w.path ?? [];
    for (let i = 0; i < (w.closedPath ? path.length : path.length - 1); i++) {
      const p = path[i];
      const q = path[(i + 1) % path.length];
      const dir = norm(sub(q, p));
      const len = dist(p, q);
      for (const o of openings) {
        const od = sub(o.b, o.a);
        const parallel = Math.abs(dot(norm(od), dir)) > 0.99;
        const mid = mul(add(o.a, o.b), 0.5);
        if (!parallel || distToSegment(mid, p, q) > (w.thickness ?? 0) / 2 + 5 * eps) continue;
        const [t0, t1] = [dot(sub(o.a, p), dir), dot(sub(o.b, p), dir)].sort((x, y) => x - y);
        const overlap = Math.max(0, Math.min(t1, len) - Math.max(t0, 0)) / m;
        const cut = overlap * Math.min(heights[o.kind], w.height / m);
        area += cut;
        volume += cut * ((w.thickness ?? 0) / m);
      }
    }
  }
  return { area, volume };
}
