// Mobilya ve yapı sembolleri kitaplığı.
// Ölçüler metredir; orijin parçanın merkezidir ve sırtı (duvara dayanan yüzü) +y yönündedir.
import { CizDocument, Entity, metersToUnit, newDocument } from '../document/types';
import { newGroupId } from '../document/groups';
import { transformEntity } from '../document/ops';
import { circlePolygon } from '../solid/mesh';
import { Vec2, v } from '../geometry/vec2';

type Draft = Record<string, unknown> & { type: Entity['type'] };

export interface FurnitureItem {
  id: string;
  name: string;
  category: string;
  build: () => Draft[];
}

const rectPts = (cx: number, cy: number, w: number, d: number): Vec2[] => [
  v(cx - w / 2, cy - d / 2), v(cx + w / 2, cy - d / 2), v(cx + w / 2, cy + d / 2), v(cx - w / 2, cy + d / 2),
];
const box = (cx: number, cy: number, w: number, d: number, height: number, baseZ = 0): Draft => ({
  type: 'solid', kind: 'box', outline: rectPts(cx, cy, w, d), baseZ, height,
});
const disc = (cx: number, cy: number, r: number, height: number, baseZ = 0): Draft => ({
  type: 'solid', kind: 'cylinder', outline: circlePolygon(v(cx, cy), r, 24), baseZ, height,
});
const rect = (cx: number, cy: number, w: number, d: number): Draft => ({
  type: 'polyline', closed: true, points: rectPts(cx, cy, w, d),
});
const line = (x1: number, y1: number, x2: number, y2: number): Draft => ({ type: 'line', start: v(x1, y1), end: v(x2, y2) });
const circle = (cx: number, cy: number, radius: number): Draft => ({ type: 'circle', center: v(cx, cy), radius });
const arc = (cx: number, cy: number, radius: number, start: number, end: number): Draft => ({
  type: 'arc', center: v(cx, cy), radius, start, end,
});

const sofa = (w: number, seats: number): Draft[] => {
  const seatW = (w - 0.3) / seats;
  return [
    box(0, -0.1, w - 0.3, 0.7, 0.42),
    box(0, 0.35, w, 0.2, 0.8),
    box(-w / 2 + 0.075, -0.1, 0.15, 0.7, 0.6),
    box(w / 2 - 0.075, -0.1, 0.15, 0.7, 0.6),
    ...Array.from({ length: seats - 1 }, (_, i) => {
      const x = -w / 2 + 0.15 + seatW * (i + 1);
      return line(x, -0.45, x, 0.25);
    }),
  ];
};
const bed = (w: number, pillows: number): Draft[] => [
  box(0, 0, w, 2, 0.5),
  ...Array.from({ length: pillows }, (_, i) => rect(((i + 0.5) / pillows - 0.5) * w, 0.72, w / pillows - 0.15, 0.36)),
  line(-w / 2, 0.4, w / 2, 0.4),
];
const chair = (cx: number, cy: number, back: 1 | -1): Draft[] => [
  box(cx, cy, 0.44, 0.44, 0.45),
  box(cx, cy + back * 0.2, 0.44, 0.04, 0.45, 0.45),
];

const HALF_PI = Math.PI / 2;

export const FURNITURE: FurnitureItem[] = [
  { id: 'koltuk3', name: 'Üçlü koltuk', category: 'Oturma', build: () => sofa(2.2, 3) },
  { id: 'koltuk2', name: 'İkili koltuk', category: 'Oturma', build: () => sofa(1.6, 2) },
  { id: 'berjer', name: 'Tekli koltuk', category: 'Oturma', build: () => sofa(0.9, 1) },
  { id: 'sehpa', name: 'Orta sehpa', category: 'Oturma', build: () => [box(0, 0, 1, 0.6, 0.4)] },
  { id: 'tv', name: 'TV ünitesi', category: 'Oturma', build: () => [box(0, 0, 1.8, 0.4, 0.45), box(0, 0.05, 1.2, 0.06, 0.7, 0.45)] },
  { id: 'yatak2', name: 'Çift kişilik yatak', category: 'Yatak odası', build: () => bed(1.6, 2) },
  { id: 'yatak1', name: 'Tek kişilik yatak', category: 'Yatak odası', build: () => bed(1, 1) },
  { id: 'komodin', name: 'Komodin', category: 'Yatak odası', build: () => [box(0, 0, 0.5, 0.4, 0.5), circle(0, 0, 0.1)] },
  { id: 'dolap', name: 'Gardırop', category: 'Yatak odası', build: () => [box(0, 0, 2, 0.6, 2.2), line(-1, -0.3, 1, 0.3), line(-1, 0.3, 1, -0.3)] },
  {
    id: 'masa4', name: 'Yemek masası (4 kişilik)', category: 'Masa',
    build: () => [box(0, 0, 1.2, 0.8, 0.75), ...[-0.3, 0.3].flatMap((x) => [...chair(x, 0.6, 1), ...chair(x, -0.6, -1)])],
  },
  {
    id: 'toplanti', name: 'Toplantı masası (8 kişilik)', category: 'Masa',
    build: () => [box(0, 0, 2.6, 1.1, 0.75), ...[-0.9, -0.3, 0.3, 0.9].flatMap((x) => [...chair(x, 0.75, 1), ...chair(x, -0.75, -1)])],
  },
  { id: 'calisma', name: 'Çalışma masası', category: 'Masa', build: () => [box(0, 0.3, 1.4, 0.7, 0.75), ...chair(0, -0.32, -1)] },
  { id: 'sandalye', name: 'Sandalye', category: 'Masa', build: () => chair(0, 0, 1) },
  { id: 'tezgah', name: 'Mutfak tezgâhı', category: 'Mutfak', build: () => [box(0, 0, 2.4, 0.6, 0.9), rect(-0.6, 0, 0.5, 0.4), circle(-0.6, 0, 0.04), ...[0.45, 0.75].flatMap((x) => [circle(x, 0.13, 0.1), circle(x, -0.13, 0.1)])] },
  { id: 'buzdolabi', name: 'Buzdolabı', category: 'Mutfak', build: () => [box(0, 0, 0.7, 0.7, 1.8), line(-0.35, -0.28, 0.35, -0.28)] },
  { id: 'camasir', name: 'Çamaşır makinesi', category: 'Mutfak', build: () => [box(0, 0, 0.6, 0.6, 0.85), circle(0, 0, 0.2)] },
  { id: 'klozet', name: 'Klozet', category: 'Banyo', build: () => [box(0, 0.26, 0.4, 0.18, 0.8), disc(0, -0.07, 0.21, 0.42)] },
  { id: 'lavabo', name: 'Lavabo', category: 'Banyo', build: () => [box(0, 0, 0.6, 0.45, 0.85), circle(0, -0.03, 0.16)] },
  { id: 'dus', name: 'Duş', category: 'Banyo', build: () => [box(0, 0, 0.9, 0.9, 0.1), line(-0.45, -0.45, 0.45, 0.45), line(-0.45, 0.45, 0.45, -0.45)] },
  { id: 'kuvet', name: 'Küvet', category: 'Banyo', build: () => [box(0, 0, 1.7, 0.75, 0.55), rect(0, 0, 1.5, 0.55), circle(0.6, 0, 0.04)] },
  { id: 'kapi', name: 'Kapı (90 cm)', category: 'Yapı', build: () => [line(-0.45, 0, -0.45, 0.9), arc(-0.45, 0, 0.9, 0, HALF_PI)] },
  {
    id: 'kapi2', name: 'Çift kanatlı kapı', category: 'Yapı',
    build: () => [line(-0.8, 0, -0.8, 0.8), arc(-0.8, 0, 0.8, 0, HALF_PI), line(0.8, 0, 0.8, 0.8), arc(0.8, 0, 0.8, HALF_PI, Math.PI)],
  },
  { id: 'pencere', name: 'Pencere (120 cm)', category: 'Yapı', build: () => [rect(0, 0, 1.2, 0.2), line(-0.6, 0, 0.6, 0)] },
  {
    id: 'merdiven', name: 'Merdiven', category: 'Yapı',
    build: () => Array.from({ length: 12 }, (_, i) => box(0, -1.54 + i * 0.28, 1, 0.28, (i + 1) * 0.175)),
  },
];

/** Parçayı belgenin biriminde üretir; belgeye eklemez. rotation radyan cinsindendir. */
export function createFurniture(doc: CizDocument, itemId: string, at: Vec2, rotation = 0): Entity[] {
  const item = FURNITURE.find((f) => f.id === itemId);
  if (!item) return [];
  const drafts = item.build();
  const groupId = drafts.length > 1 ? newGroupId(doc) : undefined;
  const zero = v(0, 0);
  return drafts.map((d, i) => {
    const e = { ...d, id: `e${doc.nextId++}`, layerId: doc.currentLayerId } as unknown as Entity;
    if (i === 0) e.itemId = item.id;
    if (groupId) e.groupId = groupId;
    if (e.type === 'solid') e.name = item.name;
    const scaled = transformEntity(e, { scale: { center: zero, factor: metersToUnit(1, doc.units) } });
    return transformEntity(transformEntity(scaled, { rotate: { center: zero, angle: rotation } }), { move: at });
  });
}

/** Küçük resim için tek parçalık belge */
export function furniturePreviewDoc(itemId: string): CizDocument {
  const doc = newDocument();
  doc.units = 'cm';
  doc.layers[0].color = '#33475b';
  doc.entities = createFurniture(doc, itemId, v(0, 0));
  return doc;
}
