// Katı modelleme araçları ve oluşturma işlevleri (2B plandan 3B'ye geçiş)
import { Vec2, v } from '../geometry/vec2';
import {
  CizDocument, Entity, LineEntity, PolylineEntity, CircleEntity, SolidEntity, SolidKind,
  defaultWallHeight, defaultWallThickness, metersToUnit,
} from '../document/types';
import { addEntitiesCmd } from '../commands/index';
import { circlePolygon, regularPolygon } from '../solid/mesh';
import { polygonArea } from '../geometry/geom';
import { Tool, ToolFacade } from './base';

export const DEFAULT_SOLID_COLOR = '#b7bfca';

export interface WallOptions {
  height: number;
  thickness: number;
  baseZ: number;
  color: string;
}

/** Seçimdeki çizgi/çoklu çizgilerden duvar katıları üretir */
export function createWallsFromSelection(doc: CizDocument, ids: string[], opts: WallOptions): SolidEntity[] {
  const out: SolidEntity[] = [];
  for (const id of ids) {
    const e = doc.entities.find((x) => x.id === id);
    if (!e) continue;
    let path: Vec2[] | null = null;
    let closedPath = false;
    if (e.type === 'line') {
      path = [e.start, e.end];
    } else if (e.type === 'polyline') {
      if (e.points.length < 2) continue;
      path = e.points.map((p) => v(p.x, p.y));
      closedPath = e.closed && e.points.length > 2;
    }
    if (!path) continue;
    out.push({
      id: `e${doc.nextId++}`,
      layerId: doc.currentLayerId,
      type: 'solid',
      kind: 'wall',
      path,
      closedPath,
      thickness: opts.thickness,
      baseZ: opts.baseZ,
      height: opts.height,
      color: opts.color,
      name: 'Duvar',
    });
  }
  return out;
}

export interface SlabOptions {
  height: number;
  baseZ: number;
  color: string;
}

/** Seçimdeki kapalı şekillerden döşeme/çatı katıları üretir */
export function createSlabsFromSelection(doc: CizDocument, ids: string[], kind: 'slab' | 'roof', opts: SlabOptions): SolidEntity[] {
  const out: SolidEntity[] = [];
  for (const id of ids) {
    const e = doc.entities.find((x) => x.id === id);
    if (!e) continue;
    let outline: Vec2[] | null = null;
    if (e.type === 'polyline' && e.closed && e.points.length >= 3) {
      outline = e.points.map((p) => v(p.x, p.y));
    } else if (e.type === 'circle') {
      outline = circlePolygon(e.center, e.radius, 48);
    }
    if (!outline) continue;
    out.push({
      id: `e${doc.nextId++}`,
      layerId: doc.currentLayerId,
      type: 'solid',
      kind,
      outline,
      baseZ: opts.baseZ,
      height: opts.height,
      color: opts.color,
      name: kind === 'slab' ? 'Döşeme' : 'Çatı',
    });
  }
  return out;
}

export interface PrimitiveOptions {
  width: number; // kutu genişliği (dünya x)
  depth: number; // kutu derinliği (dünya y)
  radius: number; // silindir/prizma yarıçapı
  height: number;
  sides: number; // prizma kenar sayısı
  color: string;
  baseZ: number;
}

/** Temel 3B nesne oluşturur (kutu, silindir, prizma) */
export function createPrimitive(
  doc: CizDocument,
  kind: 'box' | 'cylinder' | 'prism',
  at: Vec2,
  opts: PrimitiveOptions,
): SolidEntity {
  let outline: Vec2[];
  if (kind === 'box') {
    const hw = opts.width / 2;
    const hd = opts.depth / 2;
    outline = [v(at.x - hw, at.y - hd), v(at.x + hw, at.y - hd), v(at.x + hw, at.y + hd), v(at.x - hw, at.y + hd)];
  } else if (kind === 'cylinder') {
    outline = circlePolygon(at, opts.radius, 24);
  } else {
    outline = regularPolygon(at, opts.radius, opts.sides);
  }
  return {
    id: `e${doc.nextId++}`,
    layerId: doc.currentLayerId,
    type: 'solid',
    kind,
    outline,
    baseZ: opts.baseZ,
    height: opts.height,
    color: opts.color,
    name: kind === 'box' ? 'Kutu' : kind === 'cylinder' ? 'Silindir' : 'Prizma',
  };
}

/** Varsayılan parametreler (aktif birime göre) */
export function defaultPrimitiveOptions(u: 'mm' | 'cm' | 'm'): PrimitiveOptions {
  return {
    width: metersToUnit(1, u),
    depth: metersToUnit(1, u),
    radius: metersToUnit(0.5, u),
    height: metersToUnit(1, u),
    sides: 6,
    color: DEFAULT_SOLID_COLOR,
    baseZ: 0,
  };
}

export function defaultWallOptions(u: 'mm' | 'cm' | 'm'): WallOptions {
  return {
    height: defaultWallHeight(u),
    thickness: defaultWallThickness(u),
    baseZ: 0,
    color: DEFAULT_SOLID_COLOR,
  };
}

/** Seçimde duvar oluşturmaya uygun nesne var mı */
export function selectableWallPaths(doc: CizDocument, ids: string[]): Entity[] {
  return ids
    .map((id) => doc.entities.find((e) => e.id === id))
    .filter((e): e is LineEntity | PolylineEntity => !!e && (e.type === 'line' || e.type === 'polyline'));
}

/** Seçimde döşemeye uygun kapalı şekil var mı */
export function selectableClosedShapes(doc: CizDocument, ids: string[]): Entity[] {
  return ids
    .map((id) => doc.entities.find((e) => e.id === id))
    .filter((e): e is PolylineEntity | CircleEntity => {
      if (!e) return false;
      if (e.type === 'circle') return true;
      if (e.type === 'polyline') return e.closed && e.points.length >= 3 && Math.abs(polygonArea(e.points)) > 1e-9;
      return false;
    });
}

// ---------- Araç sarmalayıcıları ----------

function solidSourceTool(name: 'wall' | 'slab' | 'roof', dialogKind: 'wall' | 'slab' | 'roof', label: string): Tool {
  return {
    name,
    onActivate(f) {
      const sel = f.selectionEntities().map((e) => e.id);
      if (name === 'wall') {
        const paths = selectableWallPaths(f.doc(), sel);
        if (paths.length === 0) {
          f.status('Önce 2B görünümde duvar eksenlerini (çizgi/çoklu çizgi) çizip seçin');
          f.setPrompt(`${label} — Duvar eksenleri seçilmedi`);
          return;
        }
        f.openDialog(dialogKind, { ids: paths.map((e) => e.id) });
      } else {
        const shapes = selectableClosedShapes(f.doc(), sel);
        if (shapes.length === 0) {
          f.status('Önce 2B görünümde kapalı bir şekil (dikdörtgen/kapalı çoklu çizgi/daire) seçin');
          f.setPrompt(`${label} — Kapalı şekil seçilmedi`);
          return;
        }
        f.openDialog(dialogKind, { ids: shapes.map((e) => e.id) });
      }
      f.finishTool();
    },
  };
}

export const createWallTool = (): Tool => solidSourceTool('wall', 'wall', 'DUVAR');
export const createSlabTool = (): Tool => solidSourceTool('slab', 'slab', 'DÖŞEME');
export const createRoofTool = (): Tool => solidSourceTool('roof', 'roof', 'ÇATI');

function primitiveTool(name: 'box' | 'cylinder' | 'prism', label: string): Tool {
  return {
    name,
    onActivate(f) {
      f.setPrompt(`${label} — Yerleştirme noktası (zeminde tıklayın):`);
      f.setPreview([]);
    },
    onPointerDown(f, p) {
      f.openDialog('primitive', { kind: name, at: { x: p.x, y: p.y } });
      f.finishTool();
    },
    awaitingInput: () => true,
  };
}

export const createBoxTool = (): Tool => primitiveTool('box', 'KUTU');
export const createCylinderTool = (): Tool => primitiveTool('cylinder', 'SİLİNDİR');
export const createPrismTool = (): Tool => primitiveTool('prism', 'PRİZMA');

/** Push/pull etkileşimi 3B viewport içinde ele alınır */
export const createPushPullTool = (): Tool => ({
  name: 'pushpull',
  onActivate(f) {
    f.setPrompt('PUSH/PULL — 3B görünümde katının üst yüzeyini sürükleyin:');
    if (!f.is3D()) {
      f.status('Push/Pull yalnızca 3B görünümde çalışır');
      f.finishTool();
    }
  },
});

/** Katı ekleme komutu */
export const addSolidCmd = (solids: SolidEntity[]) => addEntitiesCmd(solids, 'Katı');

export type { SolidKind };
