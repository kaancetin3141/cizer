// Dışa aktarım için ortak şekil toplama (SVG/PDF/PNG paylaşımlı geometri)
import { Vec2, add, angleCCW, angleOf, dist, lerp, mul, norm, perp, sub, v } from '../geometry/vec2';
import {
  CizDocument, DimAngularEntity, DimLinearEntity, Entity, fmtLength, fmtAngle, getLayer,
} from '../document/types';

export interface LineItem { a: Vec2; b: Vec2; color: string }
export interface CircleItem { center: Vec2; radius: number; color: string }
export interface ArcItem { center: Vec2; radius: number; start: number; end: number; color: string }
export interface PolyItem { points: Vec2[]; closed: boolean; color: string; wallThickness: number }
export interface TextItem { p: Vec2; rotation: number; height: number; value: string; color: string }

export interface StyledShapes {
  lines: LineItem[];
  circles: CircleItem[];
  arcs: ArcItem[];
  polylines: PolyItem[];
  texts: TextItem[];
}

export function collectShapes(doc: CizDocument, includeHidden = false): StyledShapes {
  const out: StyledShapes = { lines: [], circles: [], arcs: [], polylines: [], texts: [] };
  for (const e of doc.entities) {
    const layer = getLayer(doc, e.layerId);
    if (!includeHidden && layer && !layer.visible) continue;
    const color = e.color ?? layer?.color ?? '#000000';
    switch (e.type) {
      case 'line':
        out.lines.push({ a: e.start, b: e.end, color });
        break;
      case 'polyline':
        out.polylines.push({ points: e.points.map((p) => v(p.x, p.y)), closed: e.closed, color, wallThickness: 0 });
        break;
      case 'circle':
        out.circles.push({ center: e.center, radius: e.radius, color });
        break;
      case 'arc':
        out.arcs.push({ center: e.center, radius: e.radius, start: e.start, end: e.end, color });
        break;
      case 'text':
        out.texts.push({ p: e.position, rotation: e.rotation, height: e.height, value: e.value, color });
        break;
      case 'dimLinear': {
        const parts = dimLinearGeometry(e, doc);
        out.lines.push(...parts.lines.map((l) => ({ ...l, color })));
        out.arcs.push(...parts.arcs.map((a) => ({ ...a, color })));
        out.texts.push({ ...parts.text, color });
        break;
      }
      case 'dimAngular': {
        const parts = dimAngularGeometry(e, doc);
        const arc = parts.arcs[0];
        out.arcs.push({ center: arc.center, radius: arc.radius, start: arc.start, end: arc.end, color });
        out.lines.push(...parts.lines.map((l) => ({ ...l, color })));
        out.texts.push({ ...parts.text, color });
        break;
      }
      case 'solid':
        if (e.kind === 'wall' && e.path) {
          out.polylines.push({
            points: e.path.map((p) => v(p.x, p.y)),
            closed: !!e.closedPath,
            color: e.color ?? color,
            wallThickness: e.thickness ?? 0,
          });
        } else if (e.outline) {
          out.polylines.push({
            points: e.outline.map((p) => v(p.x, p.y)),
            closed: true,
            color: e.color ?? color,
            wallThickness: 0,
          });
        }
        break;
    }
  }
  return out;
}

// ---------- Ölçü geometrisi (hem ekran hem dışa aktarım için) ----------

export interface DimParts {
  lines: { a: Vec2; b: Vec2 }[];
  arcs: ArcItem[];
  text: { p: Vec2; rotation: number; height: number; value: string };
}

/** Ok boyutu: dünya ölçeğine göre küçük değer */
function arrowSize(ref: number): number {
  return Math.max(ref * 0.012, 1e-4);
}

export function dimLinearGeometry(e: DimLinearEntity, doc: CizDocument, sizes?: { arrow?: number; text?: number }): DimParts {
  const lines: { a: Vec2; b: Vec2 }[] = [];
  const dir = sub(e.b, e.a);
  const L = Math.hypot(dir.x, dir.y);
  if (L < 1e-9) {
    return { lines, arcs: [], text: { p: e.a, rotation: 0, height: 0.1, value: '' } };
  }
  const nd = mul(dir, 1 / L);
  const n = perp(nd);
  const o = e.offset;
  const a1 = add(e.a, mul(n, o));
  const b1 = add(e.b, mul(n, o));
  const asz = sizes?.arrow ?? arrowSize(Math.max(L, Math.abs(o)));
  const th = sizes?.text ?? textHeightWorld(Math.max(L, Math.abs(o)), doc);

  // ölçü çizgisi
  lines.push({ a: a1, b: b1 });
  // uzatma çizgileri
  const over = asz * 0.6;
  const gap = asz * 0.35;
  const extA = o >= 0 ? o + over : o - over;
  lines.push({ a: add(e.a, mul(n, gap * Math.sign(o || 1))), b: add(e.a, mul(n, extA)) });
  lines.push({ a: add(e.b, mul(n, gap * Math.sign(o || 1))), b: add(e.b, mul(n, extA)) });
  // oklar (şevron)
  const mk = (tip: Vec2, d: Vec2) => {
    const back = sub(tip, mul(d, asz));
    const side = mul(perp(d), asz * 0.35);
    lines.push({ a: add(back, side), b: tip });
    lines.push({ a: add(back, mul(side, -1)), b: tip });
  };
  mk(a1, nd);
  mk(b1, mul(nd, -1));

  // metin: ölçü çizgisinin ortasında, ters dönmemiş
  let rot = angleOf(nd);
  let nn = n;
  if (rot > Math.PI / 2 && rot <= (Math.PI * 3) / 2) {
    rot += Math.PI;
    nn = mul(n, -1);
  }
  const mid = mul(add(e.a, e.b), 0.5);
  const tpos = add(add(mid, mul(n, o)), mul(nn, th * 0.6));
  const value = fmtLength(L, doc.units);
  return { lines, arcs: [], text: { p: tpos, rotation: rot, height: th, value } };
}

export function dimAngularGeometry(e: DimAngularEntity, doc: CizDocument, sizes?: { arrow?: number; text?: number }): DimParts {
  const a1 = angleOf(sub(e.a, e.vertex));
  const a2 = angleOf(sub(e.b, e.vertex));
  let sweep = angleCCW(a1, a2);
  if (sweep > Math.PI) sweep = Math.PI * 2 - sweep;
  const r = e.radius;
  const ref = Math.max(r, dist(e.vertex, e.a), dist(e.vertex, e.b));
  const asz = sizes?.arrow ?? arrowSize(ref);
  const th = sizes?.text ?? textHeightWorld(ref, doc);

  const lines: { a: Vec2; b: Vec2 }[] = [];
  const over = asz * 0.6;
  // ışın uzatmaları
  const rayEnd1 = add(e.vertex, v(Math.cos(a1) * (r + over), Math.sin(a1) * (r + over)));
  const rayEnd2 = add(e.vertex, v(Math.cos(a2) * (r + over), Math.sin(a2) * (r + over)));
  const ray1Start = add(e.vertex, v(Math.cos(a1) * Math.min(r * 0.35, dist(e.vertex, e.a) * 0.9), Math.sin(a1) * Math.min(r * 0.35, dist(e.vertex, e.a) * 0.9)));
  const ray2Start = add(e.vertex, v(Math.cos(a2) * Math.min(r * 0.35, dist(e.vertex, e.b) * 0.9), Math.sin(a2) * Math.min(r * 0.35, dist(e.vertex, e.b) * 0.9)));
  lines.push({ a: ray1Start, b: rayEnd1 });
  lines.push({ a: ray2Start, b: rayEnd2 });

  const midAngle = a1 + sweep / 2;
  const tpos = add(e.vertex, v(Math.cos(midAngle) * (r + th * 0.7), Math.sin(midAngle) * (r + th * 0.7)));
  let rot = midAngle;
  if (rot > Math.PI / 2 && rot <= (Math.PI * 3) / 2) rot += Math.PI;
  return {
    lines,
    arcs: [{ center: e.vertex, radius: r, start: a1, end: a1 + sweep, color: '#000' }],
    text: { p: tpos, rotation: rot, height: th, value: fmtAngle(sweep) },
  };
}

/** Ölçü metni yüksekliği (dünya birimi) */
function textHeightWorld(ref: number, doc: CizDocument): number {
  return Math.max(ref * 0.05, 1e-4);
}

/** İçerik kutusu (dışa aktarım çerçevesi) */
export function shapesBBox(shapes: StyledShapes): { min: Vec2; max: Vec2 } | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const acc = (x: number, y: number) => {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  };
  for (const l of shapes.lines) {
    acc(l.a.x, l.a.y);
    acc(l.b.x, l.b.y);
  }
  for (const c of shapes.circles) {
    acc(c.center.x - c.radius, c.center.y - c.radius);
    acc(c.center.x + c.radius, c.center.y + c.radius);
  }
  for (const a of shapes.arcs) {
    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      const ang = a.start + (a.end - a.start) * t;
      acc(a.center.x + Math.cos(ang) * a.radius, a.center.y + Math.sin(ang) * a.radius);
    }
  }
  for (const p of shapes.polylines) {
    const pad = p.wallThickness / 2;
    for (const pt of p.points) {
      acc(pt.x - pad, pt.y - pad);
      acc(pt.x + pad, pt.y + pad);
    }
  }
  for (const t of shapes.texts) {
    const w = t.height * 0.62 * Math.max(1, t.value.length);
    acc(t.p.x, t.p.y);
    acc(t.p.x + Math.cos(t.rotation) * w, t.p.y + Math.sin(t.rotation) * w);
    acc(t.p.x, t.p.y + t.height);
  }
  if (minX === Infinity) return null;
  return { min: v(minX, minY), max: v(maxX, maxY) };
}
