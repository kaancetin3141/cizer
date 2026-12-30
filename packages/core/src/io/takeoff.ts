// Metraj: çizimden uzunluk, alan, hacim ve adet çıkarır. Sonuçlar metre cinsindendir.
import { CizDocument, SolidEntity, entityLayer, metersToUnit } from '../document/types';
import { polygonArea } from '../geometry/geom';
import { Vec2 } from '../geometry/vec2';
import { FURNITURE } from './furniture';
import { DEFAULT_OPENINGS, OpeningHeights, wallOpenings } from './openings';

export interface TakeoffRow {
  key: string; // birim fiyat bu anahtarla saklanır
  group: string;
  label: string;
  qty: number;
  unit: 'm' | 'm²' | 'm³' | 'adet';
  info?: true; // yalnız bilgi satırı, fiyatı yoktur
}

function pathLength(pts: Vec2[], closed: boolean): number {
  let sum = 0;
  const n = pts.length;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    sum += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return sum;
}

const ITEM_BY_NAME = new Map(FURNITURE.map((f) => [f.name, f]));
const ITEM_BY_ID = new Map(FURNITURE.map((f) => [f.id, f]));

/** Yalnız görünür katmanlar sayılır. Duvar yüzeyi ve hacminden kapı ve pencere boşlukları düşülür. */
export function takeoff(doc: CizDocument, openings: OpeningHeights = DEFAULT_OPENINGS): TakeoffRow[] {
  const m = metersToUnit(1, doc.units); // 1 metre kaç birim
  const rows = new Map<string, TakeoffRow>();
  const add = (key: string, group: string, label: string, unit: TakeoffRow['unit'], qty: number): void => {
    const row = rows.get(key);
    if (row) row.qty += qty;
    else if (qty > 0) rows.set(key, { key, group, label, unit, qty });
  };
  const visible = doc.entities.filter((e) => entityLayer(doc, e).visible);

  const wall = (s: SolidEntity): void => {
    const len = pathLength(s.path ?? [], !!s.closedPath) / m;
    const h = s.height / m;
    add('duvar-uzunluk', 'Duvar', 'Duvar uzunluğu', 'm', len);
    add('duvar-yuzey', 'Duvar', 'Duvar yüzeyi (iki yüz)', 'm²', len * h * 2);
    add('duvar-hacim', 'Duvar', 'Duvar hacmi', 'm³', len * h * ((s.thickness ?? 0) / m));
  };

  const legacy = new Map<string, Set<string>>();
  for (const e of visible) {
    // Kitaplık parçasının kimliği yalnız ilk parçasındadır: kopyalama ve gruplama sayıyı bozmaz
    if (e.itemId) {
      const item = ITEM_BY_ID.get(e.itemId);
      if (item) add(`adet-${item.id}`, 'Mobilya ve yapı elemanı', item.name, 'adet', 1);
    }
    if (e.type !== 'solid') continue;
    const item = e.name ? ITEM_BY_NAME.get(e.name) : undefined;
    if (item) {
      if (!legacy.has(item.id)) legacy.set(item.id, new Set());
      legacy.get(item.id)!.add(e.groupId ?? e.id);
      continue;
    }
    if (e.kind === 'wall') wall(e);
    else {
      const area = Math.abs(polygonArea(e.outline ?? [])) / (m * m);
      const volume = area * (e.height / m);
      if (e.kind === 'slab') {
        add('doseme-alan', 'Döşeme', 'Döşeme alanı', 'm²', area);
        add('doseme-hacim', 'Döşeme', 'Döşeme hacmi', 'm³', volume);
      } else if (e.kind === 'roof') {
        add('cati-alan', 'Çatı', 'Çatı alanı (plan)', 'm²', area);
      } else add('kati-hacim', 'Diğer', 'Diğer katı hacmi', 'm³', volume);
    }
  }
  // Kimliksiz eski çizimler: parça adından ve gruptan sayılır
  for (const [id, groups] of legacy) {
    if (!rows.has(`adet-${id}`)) add(`adet-${id}`, 'Mobilya ve yapı elemanı', ITEM_BY_ID.get(id)!.name, 'adet', groups.size);
  }

  const cut = wallOpenings(doc, visible, openings);
  if (cut.area > 0) {
    rows.get('duvar-yuzey')!.qty -= cut.area * 2;
    const volume = rows.get('duvar-hacim');
    if (volume) volume.qty -= cut.volume;
    rows.set('duvar-bosluk', { key: 'duvar-bosluk', group: 'Duvar', label: 'Düşülen kapı ve pencere boşluğu (tek yüz)', unit: 'm²', qty: cut.area, info: true });
  }

  const order = ['Duvar', 'Döşeme', 'Çatı', 'Mobilya ve yapı elemanı', 'Diğer'];
  return [...rows.values()].sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group));
}

export type UnitPrices = Record<string, number>;

export function takeoffTotal(rows: TakeoffRow[], prices: UnitPrices): number {
  return rows.reduce((s, r) => s + Math.round(r.qty * (prices[r.key] ?? 0) * 100) / 100, 0);
}

/** Türkçe Excel'in doğrudan açtığı CSV: noktalı virgül ayraç, virgül ondalık */
export function takeoffCSV(rows: TakeoffRow[], prices: UnitPrices): string {
  const num = (n: number): string => n.toFixed(2).replace('.', ',');
  const lines = rows.map((r) => {
    const price = prices[r.key] ?? 0;
    return [r.group, r.label, r.unit === 'adet' ? String(r.qty) : num(r.qty), r.unit, num(price), num(r.qty * price)].join(';');
  });
  return `\uFEFF${['Bölüm;Kalem;Miktar;Birim;Birim fiyat (TL);Tutar (TL)', ...lines, `Toplam;;;;;${num(takeoffTotal(rows, prices))}`].join('\r\n')}\r\n`;
}
