// Hazır plan şablonları
import { CizDocument, Entity, SolidEntity, newDocument } from '../document/types';
import { Vec2, v } from '../geometry/vec2';
import { createFurniture } from './furniture';
import { createSampleDoc } from './sample';

export interface Template {
  id: string;
  name: string;
  detail: string;
  create: () => CizDocument;
}

interface Plan {
  name: string;
  width: number;
  depth: number;
  entrance: [number, number]; // alt duvardaki giriş boşluğu (x1, x2)
  walls: Vec2[][];
  furniture: Array<[id: string, x: number, y: number, deg?: number]>;
  texts: Array<[value: string, x: number, y: number]>;
}

function buildPlan(p: Plan): CizDocument {
  const doc = newDocument();
  doc.name = p.name;
  doc.scale = 50;
  const layer = (name: string, color: string): string => {
    const id = `L${doc.nextId++}`;
    doc.layers.push({ id, name, color, lineWidth: 1, visible: true, locked: false });
    return id;
  };
  const slab = layer('Döşeme', '#8ab4f8');
  const wall = layer('Duvar', '#e0564f');
  const furniture = layer('Mobilya', '#3fc0c9');
  const text = layer('Metin', '#9aa7b5');
  const dims = layer('Ölçü', '#e070a5');
  const push = (layerId: string, e: Record<string, unknown>): void => {
    doc.entities.push({ ...e, id: `e${doc.nextId++}`, layerId } as unknown as Entity);
  };

  const { width: w, depth: d } = p;
  push(slab, {
    type: 'solid', kind: 'slab', name: 'Döşeme', baseZ: -0.15, height: 0.15,
    outline: [v(-0.1, -0.1), v(w + 0.1, -0.1), v(w + 0.1, d + 0.1), v(-0.1, d + 0.1)],
  } satisfies Omit<SolidEntity, 'id' | 'layerId'>);
  const outer = [v(p.entrance[1], 0), v(w, 0), v(w, d), v(0, d), v(0, 0), v(p.entrance[0], 0)];
  for (const path of [outer, ...p.walls]) {
    push(wall, { type: 'solid', kind: 'wall', name: 'Duvar', path, closedPath: false, thickness: 0.2, baseZ: 0, height: 2.8 });
  }
  doc.currentLayerId = furniture;
  for (const [id, x, y, deg = 0] of p.furniture) {
    doc.entities.push(...createFurniture(doc, id, v(x, y), (deg * Math.PI) / 180));
  }
  for (const [value, x, y] of p.texts) push(text, { type: 'text', position: v(x, y), rotation: 0, height: 0.22, value });
  push(dims, { type: 'dimLinear', a: v(0, 0), b: v(w, 0), offset: -0.8 });
  push(dims, { type: 'dimLinear', a: v(w, 0), b: v(w, d), offset: -0.8 });
  return doc;
}

const STUDIO: Plan = {
  name: 'Stüdyo Daire', width: 5, depth: 6, entrance: [0.9, 1.8],
  walls: [[v(3, 0), v(3, 0.5)], [v(3, 1.4), v(3, 2.2), v(5, 2.2)]],
  furniture: [
    ['kapi', 1.35, 0], ['kapi', 3, 0.95, -90], ['pencere', 1.5, 6], ['pencere', 4, 6],
    ['dus', 4.43, 1.63], ['klozet', 4.5, 0.47, 180], ['lavabo', 3.75, 0.34, 180],
    ['buzdolabi', 0.46, 1.6, 90], ['tezgah', 0.41, 3.2, 90],
    ['dolap', 3.88, 2.62, 180], ['yatak2', 4.05, 4.88], ['koltuk2', 1.5, 5.43], ['sehpa', 1.5, 4.5],
  ],
  texts: [['BANYO', 3.15, 1.9], ['YAŞAM', 1.4, 3.4]],
};

const ONE_PLUS_ONE: Plan = {
  name: '1+1 Daire', width: 8, depth: 7, entrance: [4.85, 5.75],
  walls: [
    [v(4.6, 0), v(4.6, 1.2)], [v(4.6, 2.1), v(4.6, 7)],
    [v(4.6, 3), v(4.85, 3)], [v(5.75, 3), v(8, 3)],
    [v(6, 0), v(6, 1)], [v(6, 1.9), v(6, 3)],
  ],
  furniture: [
    ['kapi', 5.3, 0], ['kapi', 4.6, 1.65, 90], ['kapi', 5.3, 3], ['kapi', 6, 1.45, -90],
    ['pencere', 2.3, 7], ['pencere', 6.3, 7], ['pencere', 0, 2.6, 90],
    ['kuvet', 7.5, 2.03, -90], ['klozet', 7.4, 0.47, 180], ['lavabo', 6.6, 0.34, 180],
    ['yatak2', 6.2, 5.88], ['komodin', 5.1, 6.68], ['dolap', 7.58, 4.4, -90],
    ['tezgah', 1.4, 0.42, 180], ['buzdolabi', 3.05, 0.46, 180], ['masa4', 1.9, 2.6],
    ['koltuk3', 0.57, 5.2, 90], ['sehpa', 1.7, 5.2, 90], ['tv', 4.28, 5.2, -90],
  ],
  texts: [['SALON VE MUTFAK', 1.2, 3.8], ['YATAK ODASI', 5.1, 4.3], ['BANYO', 6.2, 2.6]],
};

const OFFICE: Plan = {
  name: 'Küçük Ofis', width: 10, depth: 6, entrance: [2, 3.6],
  walls: [[v(6.5, 0), v(6.5, 0.6)], [v(6.5, 1.5), v(6.5, 6)]],
  furniture: [
    ['kapi2', 2.8, 0], ['kapi', 6.5, 1.05, -90],
    ['pencere', 1.1, 6], ['pencere', 2.8, 6], ['pencere', 4.5, 6], ['pencere', 8.25, 6],
    ['calisma', 1.1, 5.2], ['calisma', 2.8, 5.2], ['calisma', 4.5, 5.2],
    ['dolap', 0.42, 2.4, 90], ['koltuk2', 5.4, 0.57, 180], ['toplanti', 8.4, 3.4, 90],
  ],
  texts: [['ÇALIŞMA ALANI', 2, 3], ['TOPLANTI', 7.6, 5.3]],
};

export const TEMPLATES: Template[] = [
  { id: 'studyo', name: 'Stüdyo daire', detail: '5 x 6 m', create: () => buildPlan(STUDIO) },
  { id: '1-1', name: '1+1 daire', detail: '8 x 7 m', create: () => buildPlan(ONE_PLUS_ONE) },
  { id: '2-1', name: '2+1 daire', detail: '8 x 6 m', create: createSampleDoc },
  { id: 'ofis', name: 'Küçük ofis', detail: '10 x 6 m', create: () => buildPlan(OFFICE) },
];
