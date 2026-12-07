// Vektörel PDF dışa aktarımı (bağımlılıksız minimal PDF yazıcı)
import { CizDocument, unitLabel } from '../document/types';
import { collectShapes, shapesBBox } from './shapes';

const A4 = [595.28, 841.89]; // pt (dikey)

/** Türkçe karakterleri WinAnsi (cp1252) uyumlu ASCII'ye çevirir */
export function transliterate(s: string): string {
  const map: Record<string, string> = {
    ç: 'c', Ç: 'C', ğ: 'g', Ğ: 'G', ı: 'i', İ: 'I', ö: 'o', Ö: 'O',
    ş: 's', Ş: 'S', ü: 'u', Ü: 'U', â: 'a', Â: 'A', î: 'i', Î: 'I',
    û: 'u', Û: 'U', é: 'e', É: 'E', '°': '°', 'µ': 'u', '·': '.',
  };
  let out = '';
  for (const ch of s) out += map[ch] ?? (ch.charCodeAt(0) > 126 ? '?' : ch);
  return out;
}

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

const escText = (s: string): string =>
  transliterate(s).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

const n2 = (x: number): string => x.toFixed(2);

export interface PdfOptions {
  pageSize?: 'A4' | 'A3';
  orientation?: 'portrait' | 'landscape' | 'auto';
  fit?: boolean; // sayfaya sığdır (varsayılan)
  marginPt?: number;
}

export function exportPDF(doc: CizDocument, opts: PdfOptions = {}): BlobPart {
  const shapes = collectShapes(doc);
  const bb = shapesBBox(shapes);
  if (!bb) throw new Error('Çizim boş; dışa aktarılacak içerik yok');

  const size = opts.pageSize === 'A3' ? [841.89, 1190.55] : A4;
  const bw = bb.max.x - bb.min.x;
  const bh = bb.max.y - bb.min.y;
  const orient =
    opts.orientation && opts.orientation !== 'auto'
      ? opts.orientation
      : bw >= bh
        ? 'landscape'
        : 'portrait';
  const [pw0, ph0] = size;
  const pw = orient === 'landscape' ? Math.max(pw0, ph0) : Math.min(pw0, ph0);
  const ph = orient === 'landscape' ? Math.min(pw0, ph0) : Math.max(pw0, ph0);
  const m = opts.marginPt ?? 30;

  // sığdırma ölçeği
  let s = Math.min((pw - 2 * m) / Math.max(bw, 1e-9), (ph - 2 * m - 18) / Math.max(bh, 1e-9));
  s = Math.max(Math.min(s, 1000), 1e-6);

  // dünya -> sayfa pt dönüşümü (y ters çevrilir, alta hizalanır)
  const tx = (x: number) => (x - bb.min.x) * s + m;
  const ty = (y: number) => ph - m - (y - bb.min.y) * s;
  const diag = Math.hypot(bw, bh);
  const thinPt = 0.6;

  const ops: string[] = [];
  ops.push('1 J'); // yuvarlak uçlar
  // beyaz zemin
  ops.push(`0 0 0 RG 1 1 1 rg ${n2(0)} ${n2(0)} ${n2(pw)} ${n2(ph)} re f`);

  for (const l of shapes.lines) {
    const [r, g, b] = hexToRgb(l.color);
    ops.push(`${n2(r)} ${n2(g)} ${n2(b)} RG ${n2(thinPt)} w`);
    ops.push(`${n2(tx(l.a.x))} ${n2(ty(l.a.y))} m ${n2(tx(l.b.x))} ${n2(ty(l.b.y))} l S`);
  }

  const K = 0.5523; // bezier daire katsayısı (daireler için kullanılmaz, yay için ayrık yaklaşım)
  void K;
  const arcTo = (cx: number, cy: number, r: number, start: number, end: number) => {
    // <= 90 derecelik parçalara böl; kontrol noktaları dairesel yay bezier yaklaşımı
    const sweep = end - start;
    const steps = Math.max(1, Math.ceil(sweep / (Math.PI / 2)));
    const p0x = cx + Math.cos(start) * r;
    const p0y = cy + Math.sin(start) * r;
    ops.push(`${n2(tx(p0x))} ${n2(ty(p0y))} m`);
    for (let i = 0; i < steps; i++) {
      const a0 = start + (sweep * i) / steps;
      const a1 = start + (sweep * (i + 1)) / steps;
      const th = a1 - a0;
      const rr = r / Math.cos(th / 6);
      const c1x = cx + Math.cos(a0 + th / 3) * rr;
      const c1y = cy + Math.sin(a0 + th / 3) * rr;
      const c2x = cx + Math.cos(a1 - th / 3) * rr;
      const c2y = cy + Math.sin(a1 - th / 3) * rr;
      const p1x = cx + Math.cos(a1) * r;
      const p1y = cy + Math.sin(a1) * r;
      ops.push(
        `${n2(tx(c1x))} ${n2(ty(c1y))} ${n2(tx(c2x))} ${n2(ty(c2y))} ${n2(tx(p1x))} ${n2(ty(p1y))} c`,
      );
    }
  };

  for (const c of shapes.circles) {
    const [r, g, b] = hexToRgb(c.color);
    ops.push(`${n2(r)} ${n2(g)} ${n2(b)} RG ${n2(thinPt)} w`);
    arcTo(c.center.x, c.center.y, c.radius, 0, Math.PI * 2);
    ops.push('S');
  }
  for (const a of shapes.arcs) {
    const [r, g, b] = hexToRgb(a.color);
    ops.push(`${n2(r)} ${n2(g)} ${n2(b)} RG ${n2(thinPt)} w`);
    arcTo(a.center.x, a.center.y, a.radius, a.start, a.end);
    ops.push('S');
  }

  for (const p of shapes.polylines) {
    if (p.points.length < 2) continue;
    const [r, g, b] = hexToRgb(p.color);
    const wpt = p.wallThickness > 0 ? Math.max(p.wallThickness * s, 0.6) : thinPt;
    ops.push(`${n2(r)} ${n2(g)} ${n2(b)} RG ${n2(wpt)} w 1 j`);
    ops.push(`${n2(tx(p.points[0].x))} ${n2(ty(p.points[0].y))} m`);
    for (let i = 1; i < p.points.length; i++) {
      ops.push(`${n2(tx(p.points[i].x))} ${n2(ty(p.points[i].y))} l`);
    }
    if (p.closed) ops.push('h');
    ops.push('S');
  }

  for (const t of shapes.texts) {
    const [r, g, b] = hexToRgb(t.color);
    const fs = Math.max(t.height * s, 4);
    const cosr = Math.cos(t.rotation);
    const sinr = Math.sin(t.rotation);
    // PDF metin matrisi: y ekseni aşağı; dünya döndürmesini telafi için -rot
    const a = cosr;
    const bb2 = -sinr;
    const c = sinr;
    const d = cosr;
    ops.push(
      `BT /F1 ${n2(fs)} Tf ${n2(r)} ${n2(g)} ${n2(b)} rg ${n2(a)} ${n2(bb2)} ${n2(c)} ${n2(d)} ${n2(tx(t.p.x))} ${n2(ty(t.p.y))} Tm (${escText(t.value)}) Tj ET`,
    );
  }

  // alt bilgi çubuğu
  const scaleText = `Çizer | ${doc.name} | 1:${doc.scale} | birim: ${unitLabel(doc.units)}`;
  ops.push(`0.45 0.48 0.52 RG 0.45 0.48 0.52 rg BT /F1 8 Tf ${n2(m)} ${n2(m - 10)} Tm (${escText(scaleText)}) Tj ET`);

  return buildPdf(ops.join('\n'), pw, ph);
}

function buildPdf(content: string, pw: number, ph: number): BlobPart {
  const enc = new TextEncoder();
  const objects: Uint8Array[] = [];
  const push = (s: string) => objects.push(enc.encode(s));

  push('<< /Type /Catalog /Pages 2 0 R >>');
  push('<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  push(
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n2(pw)} ${n2(ph)}] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>`,
  );
  push(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
  push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');

  let out = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (let i = 0; i < objects.length; i++) {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n`;
    out += new TextDecoder().decode(objects[i]);
    out += '\nendobj\n';
  }
  const xrefPos = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    out += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  return out;
}
