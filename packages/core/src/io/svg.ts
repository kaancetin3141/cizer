// SVG dışa aktarımı (vektör)
import { CizDocument } from '../document/types';
import { angleCCW } from '../geometry/vec2';
import { collectShapes, shapesBBox } from './shapes';

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** lineScale: küçük resimlerde çizgiyi görünür kılmak için kalınlık çarpanı */
export function exportSVG(doc: CizDocument, lineScale = 1): string {
  const shapes = collectShapes(doc);
  const bb = shapesBBox(shapes);
  if (!bb) throw new Error('Çizim boş; dışa aktarılacak içerik yok');
  const margin = (bb.max.x - bb.min.x + bb.max.y - bb.min.y) * 0.04 + 1;
  const minX = bb.min.x - margin;
  const minY = -bb.max.y - margin;
  const w = bb.max.x - bb.min.x + margin * 2;
  const h = bb.max.y - bb.min.y + margin * 2;
  const diag = Math.hypot(w, h);
  const thinW = Math.max(diag * 0.0012 * lineScale, 1e-5);
  const Y = (y: number) => -y;
  const parts: string[] = [];

  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${minX} ${minY} ${w} ${h}" width="${w}" height="${h}">`,
    `<rect x="${minX}" y="${minY}" width="${w}" height="${h}" fill="#ffffff"/>`,
  );

  for (const l of shapes.lines) {
    parts.push(
      `<line x1="${l.a.x}" y1="${Y(l.a.y)}" x2="${l.b.x}" y2="${Y(l.b.y)}" stroke="${l.color}" stroke-width="${thinW}" stroke-linecap="round"/>`,
    );
  }
  for (const c of shapes.circles) {
    parts.push(`<circle cx="${c.center.x}" cy="${Y(c.center.y)}" r="${c.radius}" fill="none" stroke="${c.color}" stroke-width="${thinW}"/>`);
  }
  for (const a of shapes.arcs) {
    const largeArc = angleCCW(a.start, a.end) > Math.PI ? 1 : 0;
    // y ekseni çevrildiği için dünya CCW ekranda da CCW kalır = sweep-flag 0
    const p1 = { x: a.center.x + Math.cos(a.start) * a.radius, y: Y(a.center.y + Math.sin(a.start) * a.radius) };
    const p2 = { x: a.center.x + Math.cos(a.end) * a.radius, y: Y(a.center.y + Math.sin(a.end) * a.radius) };
    parts.push(
      `<path d="M ${p1.x} ${p1.y} A ${a.radius} ${a.radius} 0 ${largeArc} 0 ${p2.x} ${p2.y}" fill="none" stroke="${a.color}" stroke-width="${thinW}"/>`,
    );
  }
  for (const p of shapes.polylines) {
    if (p.points.length < 2) continue;
    const pts = p.points.map((pt) => `${pt.x},${Y(pt.y)}`).join(' ');
    const width = p.wallThickness > 0 ? p.wallThickness : thinW;
    const fill = p.wallThickness > 0 ? 'none' : 'none';
    parts.push(
      `<polyline points="${pts}" ${p.closed ? '' : ''} fill="${fill}" stroke="${p.color}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"${p.closed ? '' : ''}/>` +
        (p.closed ? `<polygon points="${pts} ${p.points[0].x},${Y(p.points[0].y)}" fill="none" stroke="${p.color}" stroke-width="${width}" stroke-linejoin="round"/>` : ''),
    );
  }
  for (const t of shapes.texts) {
    const deg = (-t.rotation * 180) / Math.PI;
    parts.push(
      `<text x="${t.p.x}" y="${Y(t.p.y)}" font-family="Helvetica, Arial, sans-serif" font-size="${t.height}" fill="${t.color}" transform="rotate(${deg} ${t.p.x} ${Y(t.p.y)})">${esc(t.value)}</text>`,
    );
  }

  parts.push('</svg>');
  return parts.join('\n');
}
