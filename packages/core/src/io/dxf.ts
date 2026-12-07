// DXF dışa aktarım (R12) ve içe aktarma (toleranlı ayrıştırıcı)
import { CizDocument, Entity, Layer, newDocument, LAYER_PALETTE, DEFAULT_LAYER_COLOR } from '../document/types';
import { radToDeg } from '../geometry/geom';
import { collectShapes, dimLinearGeometry, dimAngularGeometry } from './shapes';
import { v, Vec2 } from '../geometry/vec2';
import { transliterate } from './pdf';

const pair = (code: number, value: string | number): string => `${code}\n${value}\n`;

function sanitizeLayerName(name: string): string {
  const t = transliterate(name).replace(/[^A-Za-z0-9_$\-]/g, '_');
  return t || 'Katman';
}

/** Türkçe olmayan karakterleri \U+ kaçışına çevirir (TEXT için) */
function dxfText(s: string): string {
  let out = '';
  for (const ch of s) {
    const cp = ch.codePointAt(0) ?? 63;
    if (cp > 126) out += `\\U+${cp.toString(16).toUpperCase().padStart(4, '0')}`;
    else if (ch === '\n') out += '\\P';
    else out += ch;
  }
  return out;
}

export function exportDXF(doc: CizDocument): string {
  const parts: string[] = [];
  // HEADER
  parts.push('0\nSECTION\n2\nHEADER\n');
  parts.push('9\n$ACADVER\n1\nAC1009\n');
  parts.push('9\n$HANDSEED\n5\nFFFF\n');
  parts.push('0\nENDSEC\n');
  // TABLES
  parts.push('0\nSECTION\n2\nTABLES\n');
  parts.push(`0\nTABLE\n2\nLAYER\n70\n${doc.layers.length}\n`);
  for (const l of doc.layers) {
    const aci = colorToAci(l.color);
    parts.push('0\nLAYER\n');
    parts.push(pair(2, sanitizeLayerName(l.name)));
    parts.push(pair(70, (l.locked ? 4 : 0) + (l.visible ? 0 : 1)));
    parts.push(pair(62, l.visible ? aci : -aci));
    parts.push(pair(6, 'CONTINUOUS'));
  }
  parts.push('0\nENDTAB\n0\nENDSEC\n');
  // ENTITIES
  parts.push('0\nSECTION\n2\nENTITIES\n');
  const layerName = (id: string): string => sanitizeLayerName(doc.layers.find((l) => l.id === id)?.name ?? '0');

  const emitLine = (layer: string, a: Vec2, b: Vec2) => {
    parts.push('0\nLINE\n');
    parts.push(pair(8, layer));
    parts.push(pair(10, a.x.toFixed(6)));
    parts.push(pair(20, a.y.toFixed(6)));
    parts.push(pair(11, b.x.toFixed(6)));
    parts.push(pair(21, b.y.toFixed(6)));
  };

  for (const e of doc.entities) {
    const ln = layerName(e.layerId);
    switch (e.type) {
      case 'line':
        emitLine(ln, e.start, e.end);
        break;
      case 'circle':
        parts.push('0\nCIRCLE\n');
        parts.push(pair(8, ln));
        parts.push(pair(10, e.center.x.toFixed(6)));
        parts.push(pair(20, e.center.y.toFixed(6)));
        parts.push(pair(40, e.radius.toFixed(6)));
        break;
      case 'arc':
        parts.push('0\nARC\n');
        parts.push(pair(8, ln));
        parts.push(pair(10, e.center.x.toFixed(6)));
        parts.push(pair(20, e.center.y.toFixed(6)));
        parts.push(pair(40, e.radius.toFixed(6)));
        parts.push(pair(50, radToDeg(e.start).toFixed(4)));
        parts.push(pair(51, radToDeg(e.end).toFixed(4)));
        break;
      case 'text':
        parts.push('0\nTEXT\n');
        parts.push(pair(8, ln));
        parts.push(pair(10, e.position.x.toFixed(6)));
        parts.push(pair(20, e.position.y.toFixed(6)));
        parts.push(pair(40, e.height.toFixed(6)));
        parts.push(pair(1, dxfText(e.value)));
        parts.push(pair(50, radToDeg(e.rotation).toFixed(4)));
        break;
      case 'polyline': {
        parts.push('0\nPOLYLINE\n');
        parts.push(pair(8, ln));
        parts.push(pair(66, 1));
        parts.push(pair(70, e.closed ? 1 : 0));
        for (const p of e.points) {
          parts.push('0\nVERTEX\n');
          parts.push(pair(8, ln));
          parts.push(pair(10, p.x.toFixed(6)));
          parts.push(pair(20, p.y.toFixed(6)));
        }
        parts.push('0\nSEQEND\n');
        parts.push(pair(8, ln));
        break;
      }
      case 'dimLinear': {
        const g = dimLinearGeometry(e, doc);
        for (const l of g.lines) emitLine(ln, l.a, l.b);
        parts.push('0\nTEXT\n');
        parts.push(pair(8, ln));
        parts.push(pair(10, g.text.p.x.toFixed(6)));
        parts.push(pair(20, g.text.p.y.toFixed(6)));
        parts.push(pair(40, g.text.height.toFixed(6)));
        parts.push(pair(1, dxfText(g.text.value)));
        parts.push(pair(50, radToDeg(g.text.rotation).toFixed(4)));
        break;
      }
      case 'dimAngular': {
        const g = dimAngularGeometry(e, doc);
        for (const l of g.lines) emitLine(ln, l.a, l.b);
        // yayı yaklaşık polyline olarak ver
        const arc = g.arcs[0];
        const steps = 32;
        const pts: Vec2[] = [];
        const sweep = arc.end - arc.start;
        for (let i = 0; i <= steps; i++) {
          const a = arc.start + (sweep * i) / steps;
          pts.push(v(arc.center.x + Math.cos(a) * arc.radius, arc.center.y + Math.sin(a) * arc.radius));
        }
        parts.push('0\nPOLYLINE\n');
        parts.push(pair(8, ln));
        parts.push(pair(66, 1));
        parts.push(pair(70, 0));
        for (const p of pts) {
          parts.push('0\nVERTEX\n');
          parts.push(pair(8, ln));
          parts.push(pair(10, p.x.toFixed(6)));
          parts.push(pair(20, p.y.toFixed(6)));
        }
        parts.push('0\nSEQEND\n');
        parts.push(pair(8, ln));
        parts.push('0\nTEXT\n');
        parts.push(pair(8, ln));
        parts.push(pair(10, g.text.p.x.toFixed(6)));
        parts.push(pair(20, g.text.p.y.toFixed(6)));
        parts.push(pair(40, g.text.height.toFixed(6)));
        parts.push(pair(1, dxfText(g.text.value)));
        parts.push(pair(50, radToDeg(g.text.rotation).toFixed(4)));
        break;
      }
      case 'solid': {
        // duvar: genişlikli polyline; diğerleri kapalı polyline
        const isWall = e.kind === 'wall' && e.path;
        const pts = isWall ? e.path! : e.outline ?? [];
        if (pts.length < 2) break;
        const closed = isWall ? !!e.closedPath : true;
        parts.push('0\nPOLYLINE\n');
        parts.push(pair(8, ln));
        parts.push(pair(66, 1));
        parts.push(pair(70, closed ? 1 : 0));
        if (isWall && e.thickness) {
          parts.push(pair(40, e.thickness.toFixed(6)));
          parts.push(pair(41, e.thickness.toFixed(6)));
        }
        for (const p of pts) {
          parts.push('0\nVERTEX\n');
          parts.push(pair(8, ln));
          parts.push(pair(10, p.x.toFixed(6)));
          parts.push(pair(20, p.y.toFixed(6)));
        }
        parts.push('0\nSEQEND\n');
        parts.push(pair(8, ln));
        break;
      }
    }
  }
  parts.push('0\nENDSEC\n0\nEOF\n');
  return parts.join('');
}

function colorToAci(hex: string): number {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  const dist = (cr: number, cg: number, cb: number) => Math.abs(r - cr) + Math.abs(g - cg) + Math.abs(b - cb);
  const table: [number, number, number, number][] = [
    [1, 255, 0, 0], [2, 255, 255, 0], [3, 0, 255, 0], [4, 0, 255, 255],
    [5, 0, 0, 255], [6, 255, 0, 255], [7, 255, 255, 255], [8, 128, 128, 128],
  ];
  let best = 7;
  let bd = Infinity;
  for (const [aci, cr, cg, cb] of table) {
    const d = dist(cr, cg, cb);
    if (d < bd) {
      bd = d;
      best = aci;
    }
  }
  return best;
}

// ---------- İçe aktarma ----------

const ACI_TO_HEX: Record<number, string> = {
  1: '#e0564f', 2: '#e0a52e', 3: '#61bd5b', 4: '#3fc0c9',
  5: '#8ab4f8', 6: '#b06bd6', 7: DEFAULT_LAYER_COLOR, 8: '#9aa7b5', 9: '#9aa7b5',
};

interface DxfPair {
  code: number;
  value: string;
}

function parsePairs(text: string): DxfPair[] {
  const lines = text.split(/\r\n|\r|\n/);
  const out: DxfPair[] = [];
  for (let i = 0; i + 1 < lines.length; i += 2) {
    const code = parseInt(lines[i].trim(), 10);
    if (Number.isNaN(code)) {
      i -= 1; // hizalama hatası: bir satır kay
      continue;
    }
    out.push({ code, value: lines[i + 1] ?? '' });
  }
  return out;
}

interface DxfEntity {
  type: string;
  pairs: DxfPair[];
}

function groupEntities(pairs: DxfPair[]): { layers: Record<string, { color: string; visible: boolean; locked: boolean }>; entities: DxfEntity[] } {
  const layers: Record<string, { color: string; visible: boolean; locked: boolean }> = {};
  const entities: DxfEntity[] = [];
  let section = '';
  let current: DxfEntity | null = null;
  let layerEntry: { name: string; color: number; flags: number } | null = null;

  const flushLayer = () => {
    if (layerEntry) {
      layers[layerEntry.name] = {
        color: ACI_TO_HEX[Math.abs(layerEntry.color)] ?? LAYER_PALETTE[entities.length % LAYER_PALETTE.length],
        visible: layerEntry.color >= 0,
        locked: (layerEntry.flags & 4) !== 0,
      };
      layerEntry = null;
    }
  };
  const flushEntity = () => {
    if (current) {
      entities.push(current);
      current = null;
    }
  };

  for (const p of pairs) {
    if (p.code === 0) {
      const val = p.value.trim().toUpperCase();
      if (val === 'SECTION') {
        section = 'pending';
        flushEntity();
        continue;
      }
      if (val === 'ENDSEC' || val === 'EOF') {
        flushEntity();
        flushLayer();
        section = '';
        continue;
      }
      if (section === 'TABLES' && val === 'LAYER') {
        flushLayer();
        layerEntry = { name: '', color: 7, flags: 0 };
        continue;
      }
      if (section === 'ENTITIES' || section === 'BLOCKS') {
        flushEntity();
        current = { type: val, pairs: [] };
        continue;
      }
      continue;
    }
    if (p.code === 2 && section === 'pending') {
      section = p.value.trim().toUpperCase();
      continue;
    }
    if (layerEntry && section === 'TABLES') {
      if (p.code === 2) layerEntry.name = p.value.trim();
      if (p.code === 62) layerEntry.color = parseInt(p.value, 10) || 7;
      if (p.code === 70) layerEntry.flags = parseInt(p.value, 10) || 0;
      continue;
    }
    if (current) current.pairs.push(p);
  }
  return { layers, entities };
}

function gp(pairs: DxfPair[], code: number, nth = 0): string | undefined {
  let seen = 0;
  for (const p of pairs) {
    if (p.code === code) {
      if (seen === nth) return p.value;
      seen++;
    }
  }
  return undefined;
}

function num(pairs: DxfPair[], code: number, fallback = 0): number {
  const s = gp(pairs, code);
  const n = s != null ? parseFloat(s) : NaN;
  return Number.isFinite(n) ? n : fallback;
}

function stripMtext(s: string): string {
  let t = s;
  t = t.replace(/\\[A-Za-z][^;\\]*;/g, ''); // biçim komutları
  t = t.replace(/[{}]/g, '');
  t = t.replace(/\\P/g, ' ');
  t = t.replace(/\\/g, '');
  return t.trim();
}

export function importDXF(text: string): { doc: CizDocument; warnings: string[] } {
  const warnings: string[] = [];
  const pairs = parsePairs(text);
  if (pairs.length === 0) throw new Error('DXF okunamadı (çift kod/değer bulunamadı)');
  const { layers, entities } = groupEntities(pairs);
  const doc = newDocument();
  doc.name = 'DXF İçe Aktarma';

  const layerMap = new Map<string, string>();
  let paletteIdx = 0;
  const ensureLayer = (name: string): string => {
    const key = name.trim() || '0';
    if (layerMap.has(key)) return layerMap.get(key)!;
    if (key === '0') {
      layerMap.set('0', doc.layers[0].id);
      return doc.layers[0].id;
    }
    const info = layers[key];
    const layer: Layer = {
      id: `L${doc.nextId++}`,
      name: key.slice(0, 31),
      color: info?.color ?? LAYER_PALETTE[paletteIdx++ % LAYER_PALETTE.length],
      lineWidth: 1,
      visible: info ? info.visible : true,
      locked: info ? info.locked : false,
    };
    doc.layers.push(layer);
    layerMap.set(key, layer.id);
    return layer.id;
  };

  let skipped = 0;
  type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
  type EntityInit = DistributiveOmit<Entity, 'id' | 'layerId'>;
  const push = (e: EntityInit & { layerId?: string }) => {
    const layer = e.layerId ?? doc.currentLayerId;
    doc.entities.push({ ...e, layerId: layer, id: `e${doc.nextId++}` } as Entity);
  };

  const polylineVertices: Vec2[] = [];
  let inPolyline = false;
  let polylineClosed = false;
  let polylineLayer = '0';
  let polylineWidth = 0;

  const flushPolyline = () => {
    if (!inPolyline) return;
    inPolyline = false;
    if (polylineVertices.length >= 2) {
      push({ type: 'polyline', points: polylineVertices.map((p) => v(p.x, p.y)), closed: polylineClosed });
    }
    polylineVertices.length = 0;
    polylineClosed = false;
  };

  for (const ent of entities) {
    const layerName = gp(ent.pairs, 8) ?? '0';
    const layerId = ensureLayer(layerName);
    switch (ent.type) {
      case 'LINE': {
        const s = v(num(ent.pairs, 10), num(ent.pairs, 20));
        const e2 = v(num(ent.pairs, 11), num(ent.pairs, 21));
        push({ type: 'line', start: s, end: e2, layerId });
        break;
      }
      case 'CIRCLE':
        push({ type: 'circle', center: v(num(ent.pairs, 10), num(ent.pairs, 20)), radius: num(ent.pairs, 40, 1), layerId });
        break;
      case 'ARC': {
        const start = (num(ent.pairs, 50) * Math.PI) / 180;
        const end = (num(ent.pairs, 51) * Math.PI) / 180;
        push({ type: 'arc', center: v(num(ent.pairs, 10), num(ent.pairs, 20)), radius: num(ent.pairs, 40, 1), start, end, layerId });
        break;
      }
      case 'TEXT': {
        const value = (gp(ent.pairs, 1) ?? '').trim();
        if (!value) break;
        const rot = (num(ent.pairs, 50) * Math.PI) / 180;
        const h = num(ent.pairs, 40, 1) || 1;
        // DXF TEXT taban hizalı; sol-üst hizaya çevir
        const pos = v(num(ent.pairs, 10), num(ent.pairs, 20) + h * 0.9);
        push({ type: 'text', position: pos, rotation: rot, height: h, value, layerId });
        break;
      }
      case 'MTEXT': {
        let value = (gp(ent.pairs, 1) ?? '');
        for (let i = 0; ; i++) {
          const extra = gp(ent.pairs, 3, i);
          if (extra == null) break;
          value += extra;
        }
        const clean = stripMtext(value);
        if (!clean) break;
        const h = num(ent.pairs, 40, 1) || 1;
        const rot = (num(ent.pairs, 50) * Math.PI) / 180;
        const pos = v(num(ent.pairs, 10), num(ent.pairs, 20) + h * 0.9);
        push({ type: 'text', position: pos, rotation: rot, height: h, value: clean, layerId });
        break;
      }
      case 'LWPOLYLINE': {
        const pts: Vec2[] = [];
        for (let i = 0; ; i++) {
          const x = gp(ent.pairs, 10, i);
          if (x == null) break;
          const y = gp(ent.pairs, 20, i);
          pts.push(v(parseFloat(x), y != null ? parseFloat(y) : 0));
        }
        const flag = num(ent.pairs, 70, 0);
        if (pts.length >= 2) push({ type: 'polyline', points: pts, closed: (flag & 1) !== 0, layerId });
        break;
      }
      case 'POLYLINE': {
        flushPolyline();
        inPolyline = true;
        polylineClosed = (num(ent.pairs, 70, 0) & 1) !== 0;
        polylineLayer = layerId;
        polylineWidth = num(ent.pairs, 40, 0);
        break;
      }
      case 'VERTEX': {
        polylineVertices.push(v(num(ent.pairs, 10), num(ent.pairs, 20)));
        break;
      }
      case 'SEQEND': {
        if (inPolyline && polylineVertices.length >= 2) {
          push({ type: 'polyline', points: polylineVertices.map((p) => v(p.x, p.y)), closed: polylineClosed, layerId: polylineLayer });
        }
        inPolyline = false;
        polylineVertices.length = 0;
        void polylineWidth;
        break;
      }
      case 'ELLIPSE': {
        const c = v(num(ent.pairs, 10), num(ent.pairs, 20));
        const mx = num(ent.pairs, 11);
        const my = num(ent.pairs, 21);
        const ratio = num(ent.pairs, 40, 1);
        const t0 = num(ent.pairs, 41, 0);
        const t1 = num(ent.pairs, 42, Math.PI * 2);
        const pts: Vec2[] = [];
        const steps = 48;
        for (let i = 0; i <= steps; i++) {
          const t = t0 + ((t1 - t0) * i) / steps;
          pts.push(v(c.x + Math.cos(t) * mx - Math.sin(t) * my * ratio, c.y + Math.sin(t) * mx + Math.cos(t) * my * ratio));
        }
        const full = Math.abs(t1 - t0 - Math.PI * 2) < 1e-6;
        if (pts.length >= 2) push({ type: 'polyline', points: pts, closed: full, layerId });
        break;
      }
      case 'POINT': {
        const p = v(num(ent.pairs, 10), num(ent.pairs, 20));
        push({ type: 'circle', center: p, radius: 0.0001, layerId });
        break;
      }
      case 'INSERT':
      case 'SPLINE':
      case 'HATCH':
      case 'DIMENSION':
        skipped++;
        break;
      default:
        skipped++;
        break;
    }
  }
  flushPolyline();

  if (doc.entities.length === 0) {
    throw new Error('DXF içinde desteklenen çizim nesnesi bulunamadı (LINE, CIRCLE, ARC, TEXT, POLYLINE)');
  }
  if (skipped > 0) {
    warnings.push(`${skipped} nesne desteklenmediği için atlandı (INSERT/SPLINE/HATCH/DIMENSION vb.)`);
  }
  return { doc, warnings };
}

export { collectShapes };
