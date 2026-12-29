// Çizer — örnek plan üretici (ilk deneyim ve 2B↔3B eş zamanlı demo için)
// 2+1 daire planı: duvar/döşeme/çatı katıları, kapı sembolleri, mobilya, ölçüler.
import { CizDocument, Entity, Layer, SolidEntity, newDocument } from '../document/types';
import { Vec2, v } from '../geometry/vec2';

export function createSampleDoc(): CizDocument {
  const doc = newDocument();
  doc.name = 'Örnek — 2+1 Daire Planı';
  doc.units = 'm';
  doc.scale = 50; // 1:50

  // ---------- katmanlar ----------
  const layerDefs: Array<[string, string]> = [
    ['Duvar', '#e0564f'],
    ['Döşeme', '#8ab4f8'],
    ['Çatı', '#e0a52e'],
    ['Mobilya', '#3fc0c9'],
    ['Metin', '#9aa7b5'],
    ['Ölçü', '#e070a5'],
  ];
  const lid: Record<string, string> = {};
  layerDefs.forEach(([name, color], i) => {
    const l: Layer = { id: `L${i + 1}`, name, color, lineWidth: 1, visible: true, locked: false };
    doc.layers.push(l);
    lid[name] = l.id;
  });

  let id = 0;
  const nextId = (): string => `e${++id}`;

  // ---------- üretici yardımcıları ----------
  const wall = (path: Vec2[], closedPath = false): Entity => ({
    type: 'solid', id: nextId(), layerId: lid['Duvar'], kind: 'wall',
    path, closedPath, thickness: 0.2, baseZ: 0, height: 2.8,
  } as SolidEntity);

  const plate = (kind: 'slab' | 'roof', baseZ: number, height: number, margin: number): Entity => ({
    type: 'solid', id: nextId(), layerId: lid[kind === 'slab' ? 'Döşeme' : 'Çatı'], kind,
    outline: [v(-margin, -margin), v(8 + margin, -margin), v(8 + margin, 6 + margin), v(-margin, 6 + margin)],
    baseZ, height,
  } as SolidEntity);

  const box = (x1: number, y1: number, x2: number, y2: number, h: number, name: string): Entity => ({
    type: 'solid', id: nextId(), layerId: lid['Mobilya'], kind: 'box', name,
    outline: [v(x1, y1), v(x2, y1), v(x2, y2), v(x1, y2)], baseZ: 0, height: h,
  } as SolidEntity);

  const cylinder = (cx: number, cy: number, r: number, h: number, name: string): Entity => {
    const outline: Vec2[] = [];
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      outline.push(v(cx + Math.cos(a) * r, cy + Math.sin(a) * r));
    }
    return {
      type: 'solid', id: nextId(), layerId: lid['Mobilya'], kind: 'cylinder', name,
      outline, baseZ: 0, height: h,
    } as SolidEntity;
  };

  const poly = (pts: Vec2[]): Entity => ({
    type: 'polyline', id: nextId(), layerId: lid['Mobilya'], points: pts, closed: true,
  });

  const txt = (x: number, y: number, value: string, height = 0.35): Entity => ({
    type: 'text', id: nextId(), layerId: lid['Metin'], position: v(x, y), rotation: 0, height, value,
  });

  const dim = (x1: number, y1: number, x2: number, y2: number, offset: number): Entity => ({
    type: 'dimLinear', id: nextId(), layerId: lid['Ölçü'], a: v(x1, y1), b: v(x2, y2), offset,
  });

  /** Kapı sembolü: menteşe + açık kanat çizgisi + süpürme yayı */
  const door = (hx: number, hy: number, r: number): Entity[] => [
    {
      type: 'line', id: nextId(), layerId: lid['Mobilya'],
      start: v(hx, hy), end: v(hx, hy + r),
    },
    {
      type: 'arc', id: nextId(), layerId: lid['Mobilya'],
      center: v(hx, hy), radius: r, start: 0, end: Math.PI / 2,
    },
  ];

  // ---------- katı öğeler ----------
  doc.entities.push(
    plate('slab', -0.15, 0.15, 0.3), // döşeme
    plate('roof', 2.8, 0.2, 0.4), // çatı
    // dış duvarlar (kapalı)
    wall([v(0, 0), v(8, 0), v(8, 6), v(0, 6)], true),
    // yatak odası duvarı (kapı boşluğu 3..4 m)
    wall([v(0, 3.8), v(3, 3.8)]),
    wall([v(4, 3.8), v(8, 3.8)]),
    // salon/mutfak ayrımı (kapı boşluğu 1.4..2.4 m)
    wall([v(4.5, 0), v(4.5, 1.4)]),
    wall([v(4.5, 2.4), v(4.5, 3.8)]),
    // mutfak tezgahı ve salon kolonu
    box(5.2, 0.15, 7.8, 0.7, 0.9, 'Tezgah'),
    cylinder(2.25, 1.9, 0.12, 2.8, 'Kolon'),
  );

  // ---------- kapı sembolleri ----------
  doc.entities.push(
    ...door(3, 3.8, 1), // yatak odası kapısı
    ...door(4.5, 1.4, 1), // mutfak kapısı
  );

  // ---------- mobilya ayak izleri ----------
  doc.entities.push(
    poly([v(0.3, 4.05), v(1.9, 4.05), v(1.9, 5.8), v(0.3, 5.8)]), // yatak
    poly([v(0.45, 0.35), v(2.65, 0.35), v(2.65, 0.9), v(0.45, 0.9)]), // koltuk
    { type: 'circle', id: nextId(), layerId: lid['Mobilya'], center: v(3.3, 2.75), radius: 0.5 }, // yemek masası
  );

  // ---------- metinler ----------
  doc.entities.push(
    txt(1.4, 2.85, 'SALON'),
    txt(5.6, 2.0, 'MUTFAK'),
    txt(2.6, 4.9, 'YATAK ODASI'),
    txt(0, 6.9, '2+1 DAİRE PLANI — 1:50', 0.45),
  );

  // ---------- ölçüler ----------
  doc.entities.push(
    dim(0, 0, 8, 0, -0.8), // genişlik (alt)
    dim(8, 0, 8, 6, -0.8), // derinlik (sağ)
    dim(0, 3.8, 3, 3.8, -0.45), // yatak odası duvarı
    dim(4.5, 0, 4.5, 3.8, -0.5), // salon/mutfak ayrımı
  );

  doc.nextId = id + 1;
  return doc;
}
