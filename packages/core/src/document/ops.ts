// Varlık işlemleri: klonlama, dönüşüm (taşı/döndür/ölçekle), ofset, kırpma
import {
  add, angleOf, angleNorm, cross, dist, mul, norm, perp, sub, v, Vec2,
} from '../geometry/vec2';
import {
  ArcEntity, CizDocument, CircleEntity, Entity, LineEntity, PolylineEntity, SolidEntity,
} from '../document/types';
import { intersectEntities, lineIntersect, polygonArea } from '../geometry/geom';

export function cloneEntity<T extends Entity>(e: T): T {
  return JSON.parse(JSON.stringify(e)) as T;
}

// ---------- Dönüşüm ----------

export interface Transform {
  move?: Vec2;
  rotate?: { center: Vec2; angle: number };
  scale?: { center: Vec2; factor: number };
}

export function transformEntity<T extends Entity>(src: T, tr: Transform): T {
  const e = cloneEntity(src);
  const sf = tr.scale?.factor ?? 1;
  const pt = (p: Vec2): Vec2 => {
    let q = v(p.x, p.y);
    if (tr.move) q = add(q, tr.move);
    if (tr.rotate) {
      const { center, angle } = tr.rotate;
      const s = Math.sin(angle);
      const c = Math.cos(angle);
      const d = sub(q, center);
      q = v(center.x + d.x * c - d.y * s, center.y + d.x * s + d.y * c);
    }
    if (tr.scale) {
      const c = tr.scale.center;
      q = v(c.x + (q.x - c.x) * sf, c.y + (q.y - c.y) * sf);
    }
    return q;
  };
  switch (e.type) {
    case 'line':
      e.start = pt(e.start);
      e.end = pt(e.end);
      break;
    case 'polyline':
      e.points = e.points.map(pt);
      break;
    case 'circle':
      e.center = pt(e.center);
      e.radius = Math.max(0.001, e.radius * sf);
      break;
    case 'arc':
      e.center = pt(e.center);
      e.radius = Math.max(0.001, e.radius * sf);
      if (tr.rotate?.angle) {
        e.start = angleNorm(e.start + tr.rotate.angle);
        e.end = angleNorm(e.end + tr.rotate.angle);
      }
      break;
    case 'text':
      e.position = pt(e.position);
      e.height = Math.max(0.001, e.height * sf);
      if (tr.rotate?.angle) e.rotation = angleNorm(e.rotation + tr.rotate.angle);
      break;
    case 'dimLinear':
      e.a = pt(e.a);
      e.b = pt(e.b);
      e.offset *= sf;
      break;
    case 'dimAngular':
      e.vertex = pt(e.vertex);
      e.a = pt(e.a);
      e.b = pt(e.b);
      e.radius *= sf;
      break;
    case 'solid':
      if (e.path) e.path = e.path.map(pt);
      if (e.outline) e.outline = e.outline.map(pt);
      if (e.thickness != null) e.thickness = Math.max(0.001, e.thickness * sf);
      e.baseZ *= sf;
      e.height = Math.max(0.001, e.height * sf);
      break;
  }
  return e;
}

// ---------- Aynalama ----------

/** Varlığı a-b doğrusuna göre aynalar; yazılar okunur kalır */
export function mirrorEntity<T extends Entity>(src: T, a: Vec2, b: Vec2): T {
  const e = cloneEntity(src);
  const axis = angleOf(sub(b, a));
  const c2 = Math.cos(2 * axis);
  const s2 = Math.sin(2 * axis);
  const pt = (p: Vec2): Vec2 => {
    const d = sub(p, a);
    return v(a.x + d.x * c2 + d.y * s2, a.y + d.x * s2 - d.y * c2);
  };
  switch (e.type) {
    case 'line':
      e.start = pt(e.start);
      e.end = pt(e.end);
      break;
    case 'polyline':
      e.points = e.points.map(pt);
      break;
    case 'circle':
      e.center = pt(e.center);
      break;
    case 'arc': {
      // aynalama yönü çevirir: yay yine saatin tersine tanımlansın diye uçlar yer değiştirir
      const { start, end } = e;
      e.center = pt(e.center);
      e.start = angleNorm(2 * axis - end);
      e.end = angleNorm(2 * axis - start);
      break;
    }
    case 'text': {
      const w = e.height * 0.62 * Math.max(1, e.value.length);
      const box = (rot: number): Vec2 => // sol alt köşeden yazının ortasına
        v((Math.cos(rot) * w - Math.sin(rot) * e.height) / 2, (Math.sin(rot) * w + Math.cos(rot) * e.height) / 2);
      const center = pt(add(e.position, box(e.rotation)));
      let rot = 2 * axis - e.rotation;
      if (Math.cos(rot) < -1e-9) rot += Math.PI;
      e.rotation = angleNorm(rot);
      e.position = sub(center, box(e.rotation));
      break;
    }
    case 'dimLinear':
      e.a = pt(e.a);
      e.b = pt(e.b);
      e.offset = -e.offset;
      break;
    case 'dimAngular': {
      const first = pt(e.a);
      e.vertex = pt(e.vertex);
      e.a = pt(e.b);
      e.b = first;
      break;
    }
    case 'solid':
      if (e.path) e.path = e.path.map(pt).reverse();
      if (e.outline) e.outline = e.outline.map(pt).reverse();
      break;
  }
  return e;
}

// ---------- Ofset ----------

/** Ofset sonucu yeni varlık; katman/kimlik ataması çağırana aittir */
export function offsetEntity(e: Entity, distOff: number, pick: Vec2): Entity | null {
  if (distOff <= 0) return null;
  switch (e.type) {
    case 'line': {
      const dir = sub(e.end, e.start);
      if (Math.hypot(dir.x, dir.y) < 1e-12) return null;
      const side = Math.sign(cross(dir, sub(pick, e.start))) || 1;
      const ov = mul(perp(norm(dir)), distOff * side);
      const out: LineEntity = { ...cloneEntity(e), start: add(e.start, ov), end: add(e.end, ov) };
      return out;
    }
    case 'circle': {
      const side = dist(pick, e.center) > e.radius ? 1 : -1;
      const r = e.radius + distOff * side;
      if (r < 0.01) return null;
      const out: CircleEntity = { ...cloneEntity(e), radius: r };
      return out;
    }
    case 'arc': {
      const side = dist(pick, e.center) > e.radius ? 1 : -1;
      const r = e.radius + distOff * side;
      if (r < 0.01) return null;
      const out: ArcEntity = { ...cloneEntity(e), radius: r };
      return out;
    }
    case 'polyline':
      return offsetPolyline(e, distOff, pick);
    default:
      return null;
  }
}

function dedupePoints(pts: Vec2[]): Vec2[] {
  const out: Vec2[] = [];
  for (const p of pts) {
    if (out.length === 0 || dist(out[out.length - 1], p) > 1e-9) out.push(p);
  }
  return out;
}

function offsetPolyline(e: PolylineEntity, d: number, pick: Vec2): PolylineEntity | null {
  const src = dedupePoints(e.points);
  if (src.length < 2) return null;
  const closed = e.closed && src.length > 2;
  const segs: [Vec2, Vec2][] = [];
  for (let i = 0; i + 1 < src.length; i++) segs.push([src[i], src[i + 1]]);
  if (closed) segs.push([src[src.length - 1], src[0]]);
  if (segs.length === 0) return null;

  // yön: en yakın segmentteki taraf
  let nearest = 0;
  let nd = Infinity;
  segs.forEach((s, i) => {
    const mid = mul(add(s[0], s[1]), 0.5);
    const dd = dist(pick, mid);
    if (dd < nd) {
      nd = dd;
      nearest = i;
    }
  });
  const nseg = segs[nearest];
  const side = Math.sign(cross(sub(nseg[1], nseg[0]), sub(pick, nseg[0]))) || 1;

  const offsets = segs.map((s) => mul(perp(norm(sub(s[1], s[0]))), d * side));
  const m = segs.length;
  const pts: Vec2[] = [];

  const corner = (i: number, j: number): Vec2 => {
    const ai = add(segs[i][0], offsets[i]);
    const bi = add(segs[i][1], offsets[i]);
    const aj = add(segs[j][0], offsets[j]);
    const bj = add(segs[j][1], offsets[j]);
    const hit = lineIntersect(ai, bi, aj, bj);
    return hit ?? add(bi, mul(sub(aj, bi), 0.5));
  };

  if (closed) {
    for (let i = 0; i < m; i++) pts.push(corner((i + m - 1) % m, i));
  } else {
    pts.push(add(segs[0][0], offsets[0]));
    for (let i = 1; i < m; i++) pts.push(corner(i - 1, i));
    pts.push(add(segs[m - 1][1], offsets[m - 1]));
  }

  const out: PolylineEntity = {
    ...cloneEntity(e),
    points: dedupePoints(pts),
    closed: false,
  };
  if (out.points.length < 2) return null;
  return out;
}

// ---------- Kırpma ----------

export interface TrimResult {
  removed: Entity[];
  added: Entity[];
}

interface ParamPath {
  domainLo: number;
  domainHi: number;
  cyclic: boolean;
  cuts: number[]; // açık aralıktaki kesme parametreleri
  paramOf(p: Vec2): number;
  pointAt(param: number): Vec2;
  /** [s0, s1] parametre aralığından kalan parça varlıkları */
  piece(s0: number, s1: number): Entity[] | null;
}

function buildPath(doc: CizDocument, e: Entity, click: Vec2): ParamPath | null {
  const others = doc.entities.filter((o) => o.id !== e.id && o.type !== 'text');
  const cutsAll: Vec2[] = [];
  for (const o of others) cutsAll.push(...intersectEntities(e, o));
  const eps = 1e-7;

  switch (e.type) {
    case 'line': {
      const dir = sub(e.end, e.start);
      const L = Math.hypot(dir.x, dir.y);
      if (L < 1e-9) return null;
      const paramOf = (p: Vec2) => ((p.x - e.start.x) * dir.x + (p.y - e.start.y) * dir.y) / (L * L);
      const cuts = cutsAll.map(paramOf).filter((t) => t > eps && t < 1 - eps);
      if (cuts.length === 0) return null;
      return {
        domainLo: 0,
        domainHi: 1,
        cyclic: false,
        cuts,
        paramOf: (p) => paramOf(p),
        pointAt: (t) => add(e.start, mul(dir, t)),
        piece: (s0, s1) => {
          if (s1 - s0 < 1e-6) return null;
          return [{ ...cloneEntity(e), start: add(e.start, mul(dir, s0)), end: add(e.start, mul(dir, s1)) }];
        },
      };
    }
    case 'circle': {
      const cuts = cutsAll.map((p) => angleOf(sub(p, e.center))).map((a) => angleNorm(a));
      if (cuts.length < 2) return null;
      return {
        domainLo: 0,
        domainHi: Math.PI * 2,
        cyclic: true,
        cuts,
        paramOf: (p) => angleNorm(angleOf(sub(p, e.center))),
        pointAt: (a) => add(e.center, v(Math.cos(a) * e.radius, Math.sin(a) * e.radius)),
        piece: (a0, a1) => {
          const sweep = angleNorm(a1 - a0);
          if (sweep < 1e-6) return null;
          if (sweep > Math.PI * 2 - 1e-6) return [{ ...cloneEntity(e) }];
          return [{ ...cloneEntity(e), type: 'arc', start: angleNorm(a0), end: angleNorm(a0 + sweep) } as ArcEntity];
        },
      };
    }
    case 'arc': {
      const sweep = angleNorm(e.end - e.start);
      if (sweep < 1e-9) return null;
      const cuts = cutsAll
        .map((p) => angleNorm(angleOf(sub(p, e.center)) - e.start))
        .filter((t) => t > eps && t < sweep - eps);
      if (cuts.length === 0) return null;
      return {
        domainLo: 0,
        domainHi: sweep,
        cyclic: false,
        cuts,
        paramOf: (p) => angleNorm(angleOf(sub(p, e.center)) - e.start),
        pointAt: (s) => {
          const a = e.start + s;
          return add(e.center, v(Math.cos(a) * e.radius, Math.sin(a) * e.radius));
        },
        piece: (s0, s1) => {
          if (s1 - s0 < 1e-6) return null;
          if (s1 - s0 > sweep - 1e-6) return [{ ...cloneEntity(e) }];
          return [
            { ...cloneEntity(e), start: angleNorm(e.start + s0), end: angleNorm(e.start + s1) } as ArcEntity,
          ];
        },
      };
    }
    case 'polyline': {
      const src = dedupePoints(e.points);
      if (src.length < 2) return null;
      const closed = e.closed && src.length > 2;
      const segs: [Vec2, Vec2][] = [];
      const cum: number[] = [0];
      for (let i = 0; i + 1 < src.length; i++) {
        segs.push([src[i], src[i + 1]]);
        cum.push(cum[i] + dist(src[i], src[i + 1]));
      }
      if (closed) {
        segs.push([src[src.length - 1], src[0]]);
        cum.push(cum[cum.length - 1] + dist(src[src.length - 1], src[0]));
      }
      const total = cum[cum.length - 1];
      if (total < 1e-9) return null;

      const pointAt = (param: number): Vec2 => {
        let p = Math.max(0, Math.min(total, param));
        for (let i = 0; i < segs.length; i++) {
          const s0 = cum[i];
          const s1 = cum[i + 1];
          if (p <= s1 || i === segs.length - 1) {
            const t = s1 - s0 > 1e-12 ? (p - s0) / (s1 - s0) : 0;
            return add(segs[i][0], mul(sub(segs[i][1], segs[i][0]), Math.max(0, Math.min(1, t))));
          }
        }
        return segs[segs.length - 1][1];
      };

      // kesme parametreleri: kesişim noktalarını yol parametresine çevir
      const cuts: number[] = [];
      for (const ip of cutsAll) {
        for (let i = 0; i < segs.length; i++) {
          if (distToSeg(ip, segs[i]) < 1e-6) {
            cuts.push(cum[i] + clampProj(ip, segs[i]) * (cum[i + 1] - cum[i]));
          }
        }
      }
      const uniq = [...new Set(cuts.map((c) => Math.round(c / 1e-7) * 1e-7))].filter(
        (c) => c > eps && c < total - eps,
      );
      if (uniq.length === 0) return null;
      uniq.sort((a, b) => a - b);

      const piece = (s0: number, s1: number): Entity[] | null => {
        if (s1 - s0 < 1e-6) return null;
        const pts: Vec2[] = [pointAt(s0)];
        for (let i = 0; i < src.length; i++) {
          const cp = cum[i];
          if (cp > s0 + 1e-9 && cp < Math.min(s1, total) - 1e-9) pts.push(src[i]);
        }
        if (s1 > total) {
          // sarmalanmış parça: başa dönen düğüm noktaları
          for (let i = 0; i < src.length; i++) {
            const cp = cum[i];
            if (cp < s1 - total - 1e-9) pts.push(src[i]);
          }
        }
        pts.push(pointAt(Math.min(s1, total)));
        const clean = dedupePoints(pts);
        if (clean.length < 2) return null;
        return [{ ...cloneEntity(e), points: clean, closed: false }];
      };

      if (closed) {
        return {
          domainLo: 0,
          domainHi: total,
          cyclic: true,
          cuts: uniq,
          paramOf: (p) => {
            let best = 0;
            let bd = Infinity;
            for (let i = 0; i < segs.length; i++) {
              const t = clampProj(p, segs[i]);
              const pp = cum[i] + t * (cum[i + 1] - cum[i]);
              const dd = dist(p, pointAt(pp));
              if (dd < bd) {
                bd = dd;
                best = pp;
              }
            }
            return best;
          },
          pointAt,
          piece: (s0, s1) => piece(s0, s1),
        };
      }
      return {
        domainLo: 0,
        domainHi: total,
        cyclic: false,
        cuts: uniq,
        paramOf: (p) => {
          let best = 0;
          let bd = Infinity;
          for (let i = 0; i < segs.length; i++) {
            const t = clampProj(p, segs[i]);
            const pp = cum[i] + t * (cum[i + 1] - cum[i]);
            const dd = dist(p, pointAt(pp));
            if (dd < bd) {
              bd = dd;
              best = pp;
            }
          }
          return best;
        },
        pointAt,
        piece: (s0, s1) => piece(s0, s1),
      };
    }
    default:
      return null;
  }
}

function clampProj(p: Vec2, seg: [Vec2, Vec2]): number {
  const d = sub(seg[1], seg[0]);
  const l2 = d.x * d.x + d.y * d.y;
  if (l2 < 1e-12) return 0;
  const t = ((p.x - seg[0].x) * d.x + (p.y - seg[0].y) * d.y) / l2;
  return Math.max(0, Math.min(1, t));
}

function distToSeg(p: Vec2, seg: [Vec2, Vec2]): number {
  const t = clampProj(p, seg);
  return dist(p, add(seg[0], mul(sub(seg[1], seg[0]), t)));
}

function projParam(p: Vec2, seg: [Vec2, Vec2]): number {
  return clampProj(p, seg) * dist(seg[0], seg[1]);
}

/** Kırpma: tıklanan parçayı, diğer varlıklarla kesişimlerden kaldırır */
export function trimEntity(doc: CizDocument, e: Entity, click: Vec2): TrimResult | null {
  const path = buildPath(doc, e, click);
  if (!path) return null;
  const span = path.domainHi - path.domainLo;
  const pc = path.paramOf(click);

  if (!path.cyclic) {
    const cuts = [...path.cuts].sort((a, b) => a - b);
    let lo = path.domainLo;
    let hi = path.domainHi;
    for (const c of cuts) {
      if (c < pc) lo = c;
    }
    for (const c of cuts) {
      if (c > pc) {
        hi = c;
        break;
      }
    }
    const added: Entity[] = [];
    const p1 = path.piece(path.domainLo, lo);
    const p2 = path.piece(hi, path.domainHi);
    if (p1) added.push(...p1);
    if (p2) added.push(...p2);
    if (added.length === 0 && lo === path.domainLo && hi === path.domainHi) return null;
    return { removed: [e], added };
  }

  // döngüsel (daire / kapalı polyline)
  const cuts = [...path.cuts].sort((a, b) => a - b);
  if (cuts.length < 2) return null;
  const cyc = (x: number) => ((x - path.domainLo) % span + span) % span;
  let lo = 0;
  let hi = 0;
  let found = false;
  for (let i = 0; i < cuts.length; i++) {
    const c0 = cuts[i];
    const c1 = i + 1 < cuts.length ? cuts[i + 1] : cuts[0] + span;
    if (cyc(pc - c0) < cyc(c1 - c0)) {
      lo = c0;
      hi = c1 >= path.domainHi + span ? cuts[0] : c1;
      found = true;
      break;
    }
  }
  if (!found) return null;
  const start = cyc(hi) + path.domainLo;
  const end = cyc(lo) + path.domainLo;
  const piece = path.piece(start, start + cyc(end - start));
  const added: Entity[] = [];
  if (piece) {
    for (const p of piece) {
      if (p.type === 'arc') {
        const a = p as ArcEntity;
        if (angleNorm(a.end - a.start) < 1e-6) continue;
      }
      added.push(p);
    }
  }
  return { removed: [e], added };
}

/** Katı varlığın taban dış hat noktaları (2B gösterim için) */
export function solidOutlinePoints(s: SolidEntity): Vec2[] {
  if (s.kind === 'wall' && s.path) {
    return s.path;
  }
  return s.outline ?? [];
}

/** Yön normalizasyonu (poligon CCW garanti) */
export function ensureCCW(pts: Vec2[]): Vec2[] {
  if (polygonArea(pts) < 0) return [...pts].reverse();
  return [...pts];
}
