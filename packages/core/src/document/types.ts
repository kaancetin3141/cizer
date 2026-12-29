// Belge veri modeli: Document, Layer, Entity türleri
import { add, angleCCW, v, Vec2 } from '../geometry/vec2';

export type Unit = 'mm' | 'cm' | 'm';

export interface Layer {
  id: string;
  name: string;
  color: string;
  lineWidth: number; // px cinsinden ekran kalınlığı
  visible: boolean;
  locked: boolean;
}

export interface BaseEntity {
  id: string;
  layerId: string;
  color?: string; // tanımsızsa katman rengi
  lineWidth?: number;
  itemId?: string; // kitaplık parçası; yalnız parçanın ilk nesnesinde bulunur, metraj bununla sayar
  groupId?: string; // aynı gruptakiler birlikte seçilir
}

export interface LineEntity extends BaseEntity {
  type: 'line';
  start: Vec2;
  end: Vec2;
}

export interface PolylineEntity extends BaseEntity {
  type: 'polyline';
  points: Vec2[];
  closed: boolean;
}

export interface CircleEntity extends BaseEntity {
  type: 'circle';
  center: Vec2;
  radius: number;
}

/** start/end radyan cinsinden; yay start'tan end'e saat yönünün TERSİNE çizilir */
export interface ArcEntity extends BaseEntity {
  type: 'arc';
  center: Vec2;
  radius: number;
  start: number;
  end: number;
}

export interface TextEntity extends BaseEntity {
  type: 'text';
  position: Vec2;
  rotation: number; // radyan
  height: number; // dünya biriminde yazı yüksekliği
  value: string;
}

/** Doğrusal ölçü: a->b doğrusu, offset = dik mesafe (a->b yönüne göre solda pozitif) */
export interface DimLinearEntity extends BaseEntity {
  type: 'dimLinear';
  a: Vec2;
  b: Vec2;
  offset: number;
}

/** Açısal ölçü: vertex köşesi, a ve b ışın uçları, radius yay yarıçapı */
export interface DimAngularEntity extends BaseEntity {
  type: 'dimAngular';
  vertex: Vec2;
  a: Vec2;
  b: Vec2;
  radius: number;
}

export type SolidKind = 'wall' | 'slab' | 'roof' | 'box' | 'cylinder' | 'prism';

/**
 * 3B katı: plan (x,y) düzleminde taban, +Z yönünde yükseklik.
 * wall: path + thickness ile süpürülen duvar; diğerleri outline poligonu ekstrüde edilir.
 */
export interface SolidEntity extends BaseEntity {
  type: 'solid';
  kind: SolidKind;
  path?: Vec2[]; // duvar ekseni
  closedPath?: boolean;
  outline?: Vec2[]; // kapalı taban poligonu (slab/roof/box/cylinder/prism)
  thickness?: number; // duvar kalınlığı
  baseZ: number;
  height: number;
  name?: string;
}

export type Entity =
  | LineEntity
  | PolylineEntity
  | CircleEntity
  | ArcEntity
  | TextEntity
  | DimLinearEntity
  | DimAngularEntity
  | SolidEntity;

export interface CizDocument {
  version: number;
  name: string;
  units: Unit;
  scale: number; // 1:scale (50, 100, 200 ...)
  layers: Layer[];
  currentLayerId: string;
  entities: Entity[];
  nextId: number;
}

export const DEFAULT_LAYER_COLOR = '#9aa7b5';

/** Yeni katmanlar için renk paleti (koyu/açık temada görünür orta tonlar) */
export const LAYER_PALETTE = [
  '#e0564f', '#e0a52e', '#61bd5b', '#3fc0c9', '#b06bd6', '#8ab4f8', '#e070a5', '#9aa7b5',
];

export function newLayer(id: string, name: string, colorIndex = 7): Layer {
  return {
    id,
    name,
    color: LAYER_PALETTE[colorIndex % LAYER_PALETTE.length],
    lineWidth: 1,
    visible: true,
    locked: false,
  };
}

export function newDocument(): CizDocument {
  const l0: Layer = {
    id: 'L0',
    name: '0',
    color: DEFAULT_LAYER_COLOR,
    lineWidth: 1,
    visible: true,
    locked: false,
  };
  return {
    version: 1,
    name: 'Adsız Çizim',
    units: 'm',
    scale: 100,
    layers: [l0],
    currentLayerId: 'L0',
    entities: [],
    nextId: 1,
  };
}

export function nextEntityId(doc: CizDocument): string {
  return `e${doc.nextId++}`;
}

export function getEntity(doc: CizDocument, id: string): Entity | undefined {
  return doc.entities.find((e) => e.id === id);
}

export function getLayer(doc: CizDocument, id: string): Layer | undefined {
  return doc.layers.find((l) => l.id === id);
}

export function entityLayer(doc: CizDocument, e: Entity): Layer {
  return getLayer(doc, e.layerId) ?? doc.layers[0];
}

export function entityColor(doc: CizDocument, e: Entity): string {
  return e.color ?? entityLayer(doc, e).color;
}

export function entityLineWidth(doc: CizDocument, e: Entity): number {
  return e.lineWidth ?? entityLayer(doc, e).lineWidth;
}

/** ---------- Birim yardımcıları ---------- */

export function unitLabel(u: Unit): string {
  return u === 'mm' ? 'mm' : u === 'cm' ? 'cm' : 'm';
}

export function unitDecimals(u: Unit): number {
  return u === 'mm' ? 0 : u === 'cm' ? 1 : 2;
}

export function fmtLength(value: number, u: Unit): string {
  const d = unitDecimals(u);
  return `${value.toFixed(d)} ${unitLabel(u)}`;
}

export function fmtNumber(value: number, u: Unit): string {
  return value.toFixed(unitDecimals(u));
}

/** Metre cinsinden bir değeri aktif birime çevirir (varsayılanlar için) */
export function metersToUnit(m: number, u: Unit): number {
  return u === 'mm' ? m * 1000 : u === 'cm' ? m * 100 : m;
}

export function defaultGrid(u: Unit): number {
  return metersToUnit(1, u);
}

export function defaultTextHeight(u: Unit): number {
  return metersToUnit(0.25, u);
}

export function defaultWallHeight(u: Unit): number {
  return metersToUnit(3, u);
}

export function defaultWallThickness(u: Unit): number {
  return metersToUnit(0.25, u);
}

export function fmtAngle(rad: number): string {
  return `${((rad * 180) / Math.PI).toFixed(1)}°`;
}

/** Yay üzerindeki açıların yay içinde olup olmadığı (CCW start -> end) */
export function angleInArc(angle: number, start: number, end: number): boolean {
  const sweep = angleCCW(start, end);
  if (sweep < 1e-12) return true;
  return angleCCW(start, angle) <= sweep;
}

export function arcPointAt(a: { center: Vec2; radius: number; start: number; end: number }, angle: number): Vec2 {
  return add(a.center, v(Math.cos(angle) * a.radius, Math.sin(angle) * a.radius));
}

export function arcStartPoint(a: { center: Vec2; radius: number; start: number }): Vec2 {
  return add(a.center, v(Math.cos(a.start) * a.radius, Math.sin(a.start) * a.radius));
}

export function arcEndPoint(a: { center: Vec2; radius: number; end: number }): Vec2 {
  return add(a.center, v(Math.cos(a.end) * a.radius, Math.sin(a.end) * a.radius));
}
