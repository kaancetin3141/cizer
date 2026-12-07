// 2B Canvas render motoru: ızgara, varlıklar, culling, seçim, önizleme, snap
import {
  CizDocument, Entity, Vec2, PreviewItem, SnapKind,
  entityBBox, entityColor, entityLineWidth, dimLinearGeometry, dimAngularGeometry,
  collectShapes, shapesBBox, textWidth,
} from '@cizer/core';
import { Viewport } from '../store/app';

export interface ThemeColors {
  bg: string;
  gridMinor: string;
  gridMajor: string;
  axisX: string;
  axisY: string;
  accent: string;
  selection: string;
  hover: string;
  text: string;
}

export const THEME_2D: Record<'dark' | 'light', ThemeColors> = {
  dark: {
    bg: '#15181d',
    gridMinor: 'rgba(255,255,255,0.05)',
    gridMajor: 'rgba(255,255,255,0.11)',
    axisX: 'rgba(224,86,79,0.55)',
    axisY: 'rgba(97,189,91,0.5)',
    accent: '#39c2b7',
    selection: '#f2a33c',
    hover: '#dfe4ec',
    text: '#e8ebf0',
  },
  light: {
    bg: '#fdfdfd',
    gridMinor: 'rgba(20,30,45,0.06)',
    gridMajor: 'rgba(20,30,45,0.13)',
    axisX: 'rgba(200,60,55,0.45)',
    axisY: 'rgba(50,150,60,0.4)',
    accent: '#0e9487',
    selection: '#d18011',
    hover: '#2a2f37',
    text: '#23272e',
  },
};

export interface RenderInput {
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
  doc: CizDocument;
  viewport: Viewport;
  theme: 'dark' | 'light';
  settings: { showGrid: boolean; gridSpacing: number };
  selection: string[];
  hover: string | null;
  preview: PreviewItem[];
  snapMarker: { p: Vec2; kind: SnapKind } | null;
  windowSel: { a: Vec2; b: Vec2; crossing: boolean } | null;
  cursor: Vec2 | null;
  crosshair: boolean;
}

export function render2D(input: RenderInput): void {
  const { ctx, w, h, doc, viewport: vp, theme } = input;
  const tc = THEME_2D[theme];
  const sx = (x: number): number => (x - vp.cx) * vp.scale + w / 2;
  const sy = (y: number): number => h / 2 - (y - vp.cy) * vp.scale;

  ctx.save();
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = tc.bg;
  ctx.fillRect(0, 0, w, h);

  // ---------- ızgara ----------
  if (input.settings.showGrid) {
    let step = input.settings.gridSpacing;
    while (step * vp.scale < 8) step *= 5;
    const minor = step;
    const major = step * 10;
    const x0 = vp.cx - w / 2 / vp.scale;
    const x1 = vp.cx + w / 2 / vp.scale;
    const y0 = vp.cy - h / 2 / vp.scale;
    const y1 = vp.cy + h / 2 / vp.scale;
    const drawLines = (spacing: number, color: string, width: number) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      for (let x = Math.ceil(x0 / spacing) * spacing; x <= x1; x += spacing) {
        ctx.moveTo(sx(x), 0);
        ctx.lineTo(sx(x), h);
      }
      for (let y = Math.ceil(y0 / spacing) * spacing; y <= y1; y += spacing) {
        ctx.moveTo(0, sy(y));
        ctx.lineTo(w, sy(y));
      }
      ctx.stroke();
    };
    if (minor * vp.scale >= 8) drawLines(minor, tc.gridMinor, 1);
    drawLines(major, tc.gridMajor, 1);
    // eksenler
    ctx.strokeStyle = tc.axisX;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, sy(0));
    ctx.lineTo(w, sy(0));
    ctx.stroke();
    ctx.strokeStyle = tc.axisY;
    ctx.beginPath();
    ctx.moveTo(sx(0), 0);
    ctx.lineTo(sx(0), h);
    ctx.stroke();
  }

  // ---------- görünür alan (culling) ----------
  const viewMinX = vp.cx - w / 2 / vp.scale - 2;
  const viewMaxX = vp.cx + w / 2 / vp.scale + 2;
  const viewMinY = vp.cy - h / 2 / vp.scale - 2;
  const viewMaxY = vp.cy + h / 2 / vp.scale + 2;
  const visible = (e: Entity): boolean => {
    const bb = entityBBox(e);
    return bb.max.x >= viewMinX && bb.min.x <= viewMaxX && bb.max.y >= viewMinY && bb.min.y <= viewMaxY;
  };

  const selSet = new Set(input.selection);
  const layerById = new Map(doc.layers.map((l) => [l.id, l]));

  // ---------- varlıklar ----------
  for (const e of doc.entities) {
    const layer = layerById.get(e.layerId);
    if (layer && !layer.visible) continue;
    if (!visible(e)) continue;
    drawEntity(ctx, e, doc, { sx, sy, scale: vp.scale, theme, selected: selSet.has(e.id), hovered: input.hover === e.id, tc });
  }

  // ---------- önizleme (araç hayaletleri) ----------
  for (const item of input.preview) {
    drawPreviewItem(ctx, item, { sx, sy, scale: vp.scale, theme, tc });
  }

  // ---------- pencere seçimi ----------
  if (input.windowSel) {
    const { a, b, crossing } = input.windowSel;
    ctx.save();
    ctx.strokeStyle = crossing ? tc.selection : tc.accent;
    ctx.fillStyle = crossing ? 'rgba(242,163,60,0.09)' : 'rgba(57,194,183,0.08)';
    ctx.setLineDash(crossing ? [4, 4] : []);
    ctx.lineWidth = 1;
    const x = Math.min(sx(a.x), sx(b.x));
    const y = Math.min(sy(a.y), sy(b.y));
    const rw = Math.abs(sx(b.x) - sx(a.x));
    const rh = Math.abs(sy(b.y) - sy(a.y));
    ctx.fillRect(x, y, rw, rh);
    ctx.strokeRect(x, y, rw, rh);
    ctx.restore();
  }

  // ---------- snap işareti ----------
  if (input.snapMarker) {
    drawSnapMarker(ctx, input.snapMarker, { sx, sy, tc });
  }

  // ---------- artı imleç ----------
  if (input.crosshair && input.cursor) {
    const px = sx(input.cursor.x);
    const py = sy(input.cursor.y);
    ctx.save();
    ctx.strokeStyle = tc.accent;
    ctx.globalAlpha = 0.28;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(px - 12, py);
    ctx.lineTo(px + 12, py);
    ctx.moveTo(px, py - 12);
    ctx.lineTo(px, py + 12);
    ctx.stroke();
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    ctx.moveTo(0, py);
    ctx.lineTo(w, py);
    ctx.moveTo(px, 0);
    ctx.lineTo(px, h);
    ctx.stroke();
    ctx.restore();
  }

  // ---------- origin ----------
  const ox = sx(0);
  const oy = sy(0);
  if (ox > -20 && ox < w + 20 && oy > -20 && oy < h + 20) {
    ctx.strokeStyle = tc.gridMajor;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(ox, oy, 4, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

interface DrawCtx {
  sx: (x: number) => number;
  sy: (y: number) => number;
  scale: number;
  theme: 'dark' | 'light';
  selected?: boolean;
  hovered?: boolean;
  tc: ThemeColors;
}

function drawEntity(ctx: CanvasRenderingContext2D, e: Entity, doc: CizDocument, dc: DrawCtx): void {
  const color = dc.selected ? dc.tc.selection : dc.hovered && !dc.selected ? dc.tc.hover : entityColor(doc, e);
  const lw = Math.max(entityLineWidth(doc, e), 0.5) * (dc.selected ? 1.6 : 1);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = lw;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (e.type) {
    case 'line':
      line(ctx, e.start, e.end, dc);
      break;
    case 'polyline':
      path(ctx, e.points, e.closed, dc);
      break;
    case 'circle':
      circle(ctx, e.center, e.radius, dc);
      break;
    case 'arc':
      arcPath(ctx, e.center, e.radius, e.start, e.end, dc);
      ctx.stroke();
      break;
    case 'text': {
      const fs = Math.max(e.height * dc.scale, 2);
      ctx.save();
      ctx.translate(dc.sx(e.position.x), dc.sy(e.position.y));
      ctx.rotate(-e.rotation);
      ctx.font = `${fs}px "Segoe UI", system-ui, sans-serif`;
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(e.value, 0, 0);
      ctx.restore();
      break;
    }
    case 'dimLinear': {
      const g = dimLinearGeometry(e, doc, { arrow: 9 / dc.scale, text: 13 / dc.scale });
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1, lw * 0.8);
      for (const l of g.lines) line(ctx, l.a, l.b, dc);
      drawDimText(ctx, g.text, dc, color);
      break;
    }
    case 'dimAngular': {
      const g = dimAngularGeometry(e, doc, { arrow: 9 / dc.scale, text: 13 / dc.scale });
      const arc = g.arcs[0];
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1, lw * 0.8);
      for (const l of g.lines) line(ctx, l.a, l.b, dc);
      arcPath(ctx, arc.center, arc.radius, arc.start, arc.end, dc);
      ctx.stroke();
      drawDimText(ctx, g.text, dc, color);
      break;
    }
    case 'solid':
      drawSolidFootprint(ctx, e, dc);
      break;
  }
}

function drawDimText(
  ctx: CanvasRenderingContext2D,
  t: { p: Vec2; rotation: number; height: number; value: string },
  dc: DrawCtx,
  color: string,
): void {
  const fs = Math.max(t.height * dc.scale, 8);
  ctx.save();
  ctx.translate(dc.sx(t.p.x), dc.sy(t.p.y));
  ctx.rotate(-t.rotation);
  ctx.fillStyle = color;
  ctx.font = `600 ${fs}px "Segoe UI", system-ui, sans-serif`;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(t.value, 0, 0);
  ctx.restore();
}

function drawSolidFootprint(ctx: CanvasRenderingContext2D, e: Extract<Entity, { type: 'solid' }>, dc: DrawCtx): void {
  const color = dc.selected ? dc.tc.selection : e.color ?? entityLayerColorFallback(e);
  if (e.kind === 'wall' && e.path) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.globalAlpha = dc.selected ? 0.95 : 0.82;
    ctx.lineWidth = Math.max((e.thickness ?? 0) * dc.scale, 1);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    e.path.forEach((p, i) => (i === 0 ? ctx.moveTo(dc.sx(p.x), dc.sy(p.y)) : ctx.lineTo(dc.sx(p.x), dc.sy(p.y))));
    if (e.closedPath) ctx.closePath();
    ctx.stroke();
    ctx.restore();
    return;
  }
  const outline = e.outline ?? [];
  if (outline.length < 3) return;
  ctx.save();
  ctx.beginPath();
  outline.forEach((p, i) => (i === 0 ? ctx.moveTo(dc.sx(p.x), dc.sy(p.y)) : ctx.lineTo(dc.sx(p.x), dc.sy(p.y))));
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.16;
  ctx.fill();
  ctx.globalAlpha = dc.selected ? 1 : 0.8;
  ctx.lineWidth = Math.max(1, ctx.lineWidth);
  ctx.stroke();
  ctx.restore();
}

function entityLayerColorFallback(e: Extract<Entity, { type: 'solid' }>): string {
  return e.color ?? '#9aa7b5';
}

function line(ctx: CanvasRenderingContext2D, a: Vec2, b: Vec2, dc: DrawCtx): void {
  ctx.beginPath();
  ctx.moveTo(dc.sx(a.x), dc.sy(a.y));
  ctx.lineTo(dc.sx(b.x), dc.sy(b.y));
  ctx.stroke();
}

function path(ctx: CanvasRenderingContext2D, pts: Vec2[], closed: boolean, dc: DrawCtx): void {
  if (pts.length < 2) return;
  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(dc.sx(p.x), dc.sy(p.y)) : ctx.lineTo(dc.sx(p.x), dc.sy(p.y))));
  if (closed) ctx.closePath();
  ctx.stroke();
}

function circle(ctx: CanvasRenderingContext2D, c: Vec2, r: number, dc: DrawCtx): void {
  ctx.beginPath();
  ctx.arc(dc.sx(c.x), dc.sy(c.y), Math.max(r * dc.scale, 0.5), 0, Math.PI * 2);
  ctx.stroke();
}

/** dünya CCW yayını canvas'a çizer (canvas y aşağı: açı = -dünya açısı, saat yönü = anticlockwise) */
function arcPath(ctx: CanvasRenderingContext2D, c: Vec2, r: number, start: number, end: number, dc: DrawCtx): void {
  ctx.beginPath();
  ctx.arc(dc.sx(c.x), dc.sy(c.y), Math.max(r * dc.scale, 0.5), -start, -end, true);
}

// ---------- önizleme ----------

function drawPreviewItem(ctx: CanvasRenderingContext2D, item: PreviewItem, dc: DrawCtx): void {
  ctx.save();
  ctx.strokeStyle = dc.tc.accent;
  ctx.fillStyle = dc.tc.accent;
  ctx.lineWidth = 1.25;
  ctx.setLineDash([6, 4]);
  switch (item.kind) {
    case 'line':
      line(ctx, item.a, item.b, dc);
      break;
    case 'polyline':
      path(ctx, item.points, item.closed, dc);
      break;
    case 'rect': {
      path(ctx, [item.a, { x: item.b.x, y: item.a.y }, item.b, { x: item.a.x, y: item.b.y }], true, dc);
      break;
    }
    case 'circle':
      circle(ctx, item.center, item.radius, dc);
      break;
    case 'arc':
      arcPath(ctx, item.center, item.radius, item.start, item.end, dc);
      ctx.stroke();
      break;
    case 'point': {
      const px = dc.sx(item.p.x);
      const py = dc.sy(item.p.y);
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.rect(px - 4, py - 4, 8, 8);
      ctx.stroke();
      break;
    }
    case 'text': {
      const fs = Math.max(item.height * dc.scale, 8);
      ctx.setLineDash([]);
      ctx.translate(dc.sx(item.p.x), dc.sy(item.p.y));
      ctx.rotate(-item.rotation);
      ctx.font = `${fs}px "Segoe UI", system-ui, sans-serif`;
      ctx.fillText(item.value, 0, 0);
      break;
    }
    case 'dimLinear': {
      const fake = { type: 'dimLinear', id: '', layerId: '', a: item.a, b: item.b, offset: item.offset } as Parameters<typeof dimLinearGeometry>[0];
      const g = dimLinearGeometry(fake, { units: 'm', scale: 100, layers: [], entities: [], currentLayerId: '', nextId: 0, name: '', version: 1 } as CizDocument, { arrow: 9 / dc.scale, text: 13 / dc.scale });
      for (const l of g.lines) line(ctx, l.a, l.b, dc);
      drawDimText(ctx, g.text, dc, dc.tc.accent);
      break;
    }
    case 'dimAngular': {
      const fake = { type: 'dimAngular', id: '', layerId: '', vertex: item.vertex, a: item.a, b: item.b, radius: item.radius } as Parameters<typeof dimAngularGeometry>[0];
      const g = dimAngularGeometry(fake, { units: 'm', scale: 100, layers: [], entities: [], currentLayerId: '', nextId: 0, name: '', version: 1 } as CizDocument, { arrow: 9 / dc.scale, text: 13 / dc.scale });
      const arc = g.arcs[0];
      arcPath(ctx, arc.center, arc.radius, arc.start, arc.end, dc);
      ctx.stroke();
      for (const l of g.lines) line(ctx, l.a, l.b, dc);
      drawDimText(ctx, g.text, dc, dc.tc.accent);
      break;
    }
    case 'entities': {
      ctx.globalAlpha = 0.75;
      ctx.setLineDash([5, 4]);
      for (const e of item.entities) {
        const dc2: DrawCtx = { ...dc, selected: false, hovered: false, tc: { ...dc.tc, selection: dc.tc.accent, hover: dc.tc.accent } };
        ctx.strokeStyle = dc.tc.accent;
        ctx.fillStyle = dc.tc.accent;
        drawEntityAsGhost(ctx, e, dc2);
      }
      break;
    }
  }
  ctx.restore();
}

function drawEntityAsGhost(ctx: CanvasRenderingContext2D, e: Entity, dc: DrawCtx): void {
  switch (e.type) {
    case 'line':
      line(ctx, e.start, e.end, dc);
      break;
    case 'polyline':
      path(ctx, e.points, e.closed, dc);
      break;
    case 'circle':
      circle(ctx, e.center, e.radius, dc);
      break;
    case 'arc':
      arcPath(ctx, e.center, e.radius, e.start, e.end, dc);
      ctx.stroke();
      break;
    case 'text': {
      const fs = Math.max(e.height * dc.scale, 2);
      ctx.save();
      ctx.translate(dc.sx(e.position.x), dc.sy(e.position.y));
      ctx.rotate(-e.rotation);
      ctx.font = `${fs}px "Segoe UI", system-ui, sans-serif`;
      ctx.fillText(e.value, 0, 0);
      ctx.restore();
      break;
    }
    case 'dimLinear': {
      const g = dimLinearGeometry(e, { units: 'm', layers: [], entities: [], currentLayerId: '', nextId: 0, name: '', scale: 100, version: 1 } as unknown as CizDocument, { arrow: 9 / dc.scale, text: 13 / dc.scale });
      for (const l of g.lines) line(ctx, l.a, l.b, dc);
      drawDimText(ctx, g.text, dc, dc.tc.accent);
      break;
    }
    case 'dimAngular': {
      const g = dimAngularGeometry(e, { units: 'm', layers: [], entities: [], currentLayerId: '', nextId: 0, name: '', scale: 100, version: 1 } as unknown as CizDocument, { arrow: 9 / dc.scale, text: 13 / dc.scale });
      const arc = g.arcs[0];
      arcPath(ctx, arc.center, arc.radius, arc.start, arc.end, dc);
      ctx.stroke();
      for (const l of g.lines) line(ctx, l.a, l.b, dc);
      drawDimText(ctx, g.text, dc, dc.tc.accent);
      break;
    }
    case 'solid':
      drawSolidFootprint(ctx, e, { ...dc, selected: false });
      break;
  }
}

// ---------- snap işaretleri ----------

function drawSnapMarker(
  ctx: CanvasRenderingContext2D,
  m: { p: Vec2; kind: SnapKind },
  dc: { sx: (x: number) => number; sy: (y: number) => number; tc: ThemeColors },
): void {
  const x = dc.sx(m.p.x);
  const y = dc.sy(m.p.y);
  const s = 5;
  ctx.save();
  ctx.strokeStyle = dc.tc.accent;
  ctx.fillStyle = dc.tc.accent;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  switch (m.kind) {
    case 'endpoint':
      ctx.rect(x - s, y - s, s * 2, s * 2);
      ctx.stroke();
      break;
    case 'midpoint':
      ctx.moveTo(x - s, y + s * 0.8);
      ctx.lineTo(x, y - s);
      ctx.lineTo(x + s, y + s * 0.8);
      ctx.closePath();
      ctx.stroke();
      break;
    case 'center':
      ctx.arc(x, y, s, 0, Math.PI * 2);
      ctx.moveTo(x, y);
      ctx.arc(x, y, 1.5, 0, Math.PI * 2);
      ctx.stroke();
      break;
    case 'intersection':
      ctx.moveTo(x - s, y - s);
      ctx.lineTo(x + s, y + s);
      ctx.moveTo(x + s, y - s);
      ctx.lineTo(x - s, y + s);
      ctx.stroke();
      break;
    case 'quadrant':
      ctx.moveTo(x, y - s);
      ctx.lineTo(x + s * 0.8, y);
      ctx.lineTo(x, y + s);
      ctx.lineTo(x - s * 0.8, y);
      ctx.closePath();
      ctx.stroke();
      break;
    case 'grid':
      ctx.rect(x - 2.5, y - 2.5, 5, 5);
      ctx.fill();
      break;
  }
  ctx.restore();
}

// ---------- PNG dışa aktarımı ----------

export function renderShapesToCanvas(canvas: HTMLCanvasElement, doc: CizDocument): void {
  const shapes = collectShapes(doc);
  const bb = shapesBBox(shapes);
  if (!bb) throw new Error('Çizim boş');
  const margin = Math.max((bb.max.x - bb.min.x + bb.max.y - bb.min.y) * 0.03, 0.5);
  const bw = Math.max(bb.max.x - bb.min.x, 1e-6) + margin * 2;
  const bh = Math.max(bb.max.y - bb.min.y, 1e-6) + margin * 2;
  const W = 1920;
  const H = Math.round((bh / bw) * W);
  canvas.width = W;
  canvas.height = Math.max(H, 200);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas bağlamı alınamadı');
  const scale = Math.min(W / bw, H / bh);
  const ox = (W - (bb.max.x - bb.min.x) * scale) / 2 - bb.min.x * scale;
  const oy = (H + (bb.max.y - bb.min.y) * scale) / 2 + bb.min.y * scale;
  const sx = (x: number) => x * scale + ox;
  const sy = (y: number) => oy - y * scale;
  const dc: DrawCtx = { sx, sy, scale, theme: 'light', selected: false, hovered: false, tc: THEME_2D.light };

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);
  const thin = Math.max(bw * 0.0009, 0.4 / scale);

  for (const l of shapes.lines) {
    ctx.strokeStyle = l.color;
    ctx.lineWidth = thin * scale;
    ctx.beginPath();
    ctx.moveTo(sx(l.a.x), sy(l.a.y));
    ctx.lineTo(sx(l.b.x), sy(l.b.y));
    ctx.stroke();
  }
  for (const c of shapes.circles) {
    ctx.strokeStyle = c.color;
    ctx.lineWidth = thin * scale;
    ctx.beginPath();
    ctx.arc(sx(c.center.x), sy(c.center.y), c.radius * scale, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (const a of shapes.arcs) {
    ctx.strokeStyle = a.color;
    ctx.lineWidth = thin * scale;
    ctx.beginPath();
    ctx.arc(sx(a.center.x), sy(a.center.y), a.radius * scale, -a.start, -a.end, true);
    ctx.stroke();
  }
  for (const p of shapes.polylines) {
    if (p.points.length < 2) continue;
    ctx.strokeStyle = p.color;
    ctx.lineWidth = Math.max(p.wallThickness * scale, thin * scale);
    ctx.lineJoin = 'round';
    ctx.beginPath();
    p.points.forEach((pt, i) => (i === 0 ? ctx.moveTo(sx(pt.x), sy(pt.y)) : ctx.lineTo(sx(pt.x), sy(pt.y))));
    if (p.closed) ctx.closePath();
    ctx.stroke();
  }
  for (const t of shapes.texts) {
    ctx.save();
    ctx.translate(sx(t.p.x), sy(t.p.y));
    ctx.rotate(-t.rotation);
    ctx.fillStyle = t.color;
    ctx.font = `${Math.max(t.height * scale, 6)}px "Segoe UI", system-ui, sans-serif`;
    ctx.fillText(t.value, 0, 0);
    ctx.restore();
  }
  void textWidth;
}
