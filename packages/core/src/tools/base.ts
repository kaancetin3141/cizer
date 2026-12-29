// Araç çerçevesi: platformdan bağımsız durum makineleri + komut satırı girdi ayrıştırma
import { Vec2, add, v } from '../geometry/vec2';
import { CizDocument, Entity, Unit, defaultTextHeight } from '../document/types';
import { Command } from '../commands/index';
import { SnapKind } from './snap';

export type ToolName =
  | 'select'
  | 'line'
  | 'polyline'
  | 'rect'
  | 'circle'
  | 'arc'
  | 'text'
  | 'dimLinear'
  | 'dimAngular'
  | 'move'
  | 'copy'
  | 'rotate'
  | 'scale'
  | 'offset'
  | 'mirror'
  | 'furniture'
  | 'trim'
  | 'erase'
  | 'wall'
  | 'slab'
  | 'roof'
  | 'box'
  | 'cylinder'
  | 'prism'
  | 'pushpull';

export interface PointerInfo {
  shift: boolean;
  ctrl: boolean;
  alt: boolean;
  button: number; // 0 sol, 1 orta, 2 sağ
  pointerType: string; // 'mouse' | 'pen' | 'touch'
  pressure: number;
}

export interface KeyInfo {
  shift: boolean;
  ctrl: boolean;
  alt: boolean;
}

export type PreviewItem =
  | { kind: 'line'; a: Vec2; b: Vec2 }
  | { kind: 'polyline'; points: Vec2[]; closed: boolean }
  | { kind: 'circle'; center: Vec2; radius: number }
  | { kind: 'arc'; center: Vec2; radius: number; start: number; end: number }
  | { kind: 'point'; p: Vec2 }
  | { kind: 'text'; p: Vec2; height: number; rotation: number; value: string }
  | { kind: 'dimLinear'; a: Vec2; b: Vec2; offset: number }
  | { kind: 'dimAngular'; vertex: Vec2; a: Vec2; b: Vec2; radius: number }
  | { kind: 'rect'; a: Vec2; b: Vec2 }
  | { kind: 'entities'; entities: Entity[] };

export type DialogKind =
  | 'wall'
  | 'slab'
  | 'roof'
  | 'primitive'
  | 'settings'
  | 'new'
  | 'about'
  | 'projects'
  | 'furniture'
  | 'takeoff'
  | 'export';

/** Araçların mağaza (store) ile konuştuğu arayüz */
export interface ToolFacade {
  doc(): CizDocument;
  unit(): Unit;
  textHeight(): number;
  selection(): string[];
  selectionEntities(): Entity[];
  setSelection(ids: string[]): void;
  setHover(id: string | null): void;
  execute(cmd: Command): void;
  setPrompt(s: string): void;
  status(s: string): void;
  setPreview(items: PreviewItem[]): void;
  /** ayarlara göre snap uygular; imleci ham noktaya döndürebilir */
  snap(raw: Vec2): Vec2;
  lastSnap(): { p: Vec2; kind: SnapKind } | null;
  /** ortho (F8) açık mı; araçlar yön kısıtı için kullanır */
  ortho(): boolean;
  worldTol(px?: number): number;
  currentLayerId(): string;
  finishTool(name?: string): void;
  openDialog(kind: DialogKind, data?: Record<string, unknown>): void;
  is3D(): boolean;
}

export interface Tool {
  readonly name: ToolName;
  onActivate?(f: ToolFacade): void;
  onDeactivate?(): void;
  onPointerDown?(f: ToolFacade, p: Vec2, e: PointerInfo): void;
  onPointerMove?(f: ToolFacade, p: Vec2, e: PointerInfo): void;
  onPointerUp?(f: ToolFacade, p: Vec2, e: PointerInfo): void;
  onDoubleClick?(f: ToolFacade, p: Vec2, e: PointerInfo): void;
  /** Escape/Enter/Delete gibi tuşlar; true dönerse işlendi demektir */
  onKey?(f: ToolFacade, key: string, e: KeyInfo): boolean;
  /** komut satırı metin girişi; true dönerse işlendi */
  onText?(f: ToolFacade, text: string): boolean;
  /** araç şu an metin/koordinat girişi bekliyor mu (komut satırı ipucu için) */
  awaitingInput?: () => boolean;
}

// ---------- Komut satırı girdi ayrıştırma ----------

export interface PointInput {
  point: Vec2;
  relative: boolean;
}

/** "x,y" | "@dx,dy" | "r<a" | "@r<a" biçimlerini ayrıştırır */
export function parsePointInput(text: string, base: Vec2 | null): PointInput | null {
  const s = text.trim();
  if (!s) return null;
  let rel = false;
  let body = s;
  if (body.startsWith('@')) {
    rel = true;
    body = body.slice(1);
  }
  const polar = body.match(/^(-?\d+(?:\.\d+)?)\s*<\s*(-?\d+(?:\.\d+)?)$/);
  if (polar) {
    const r = parseFloat(polar[1]);
    const a = (parseFloat(polar[2]) * Math.PI) / 180;
    let p = v(Math.cos(a) * r, Math.sin(a) * r);
    if (rel && base) p = add(base, p);
    else if (!rel && base) p = add(base, p); // araç bağlamında mutlak olmayan r<a de tabana göre
    return { point: p, relative: rel };
  }
  const xy = body.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
  if (xy) {
    let p = v(parseFloat(xy[1]), parseFloat(xy[2]));
    if (rel && base) p = add(base, p);
    return { point: p, relative: rel };
  }
  return null;
}

/** Düz sayı ayrıştırır ("50", "12.5") */
export function parseNumber(text: string): number | null {
  const m = text.trim().match(/^-?\d+(?:\.\d+)?$/);
  return m ? parseFloat(m[0]) : null;
}

/** "<45" biçiminde açı ayrıştırır (derece) */
export function parseAngleInput(text: string): number | null {
  const m = text.trim().match(/^<\s*(-?\d+(?:\.\d+)?)$/);
  return m ? (parseFloat(m[1]) * Math.PI) / 180 : null;
}

/** Metin yüksekliği varsayılanı */
export const toolTextHeight = (u: Unit): number => defaultTextHeight(u);
