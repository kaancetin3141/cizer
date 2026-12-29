// Merkezî uygulama durumu: belge, araçlar, görünüm, ayarlar, dosya işlemleri
import { useSyncExternalStore } from 'react';
import {
  CizDocument, Command, Entity, History, Tool, ToolFacade, ToolName, PreviewItem, DialogKind,
  computeSnap, SnapKind, newDocument, getEntity,
  addEntitiesCmd, removeEntitiesCmd, setDocPropsCmd, addLayerCmd, updateLayerCmd, removeLayerCmd,
  createLineTool, createPolylineTool, createRectTool, createCircleTool, createArcTool,
  createTextTool, createSelectTool, createTransformTool, createOffsetTool, createTrimTool,
  createMirrorTool, createFurnitureTool, withGroups, newGroupId, setPropsCmd, batchCmd,
  ProjectStore, KeyValueStore, TEMPLATES,
  createEraseTool, createDimLinearTool, createDimAngularTool,
  createWallTool, createSlabTool, createRoofTool, createBoxTool, createCylinderTool,
  createPrismTool, createPushPullTool,
  serializeDocument, parseDocument, exportSVG, exportPDF, exportDXF, exportOBJ, exportGLTF,
  importDXF, docBBox, defaultGrid, defaultTextHeight, metersToUnit, Unit,
  createWallsFromSelection, createSlabsFromSelection, createPrimitive, LAYER_PALETTE,
  createSampleDoc,
  v, Vec2,
} from '@cizer/core';
import { getPlatformIO } from '../platform/platformIO';

export interface Viewport {
  cx: number;
  cy: number;
  scale: number; // px / dünya birimi
}

export type Mode = '2d' | '3d';

export interface Settings {
  showGrid: boolean;
  snapEndpoint: boolean;
  snapMidpoint: boolean;
  snapCenter: boolean;
  snapIntersection: boolean;
  snapGrid: boolean;
  ortho: boolean;
  gridSpacing: number;
  textHeight: number;
  autosave: boolean;
}

export interface View3DState {
  camera: 'perspective' | 'ortho';
  renderMode: 'wireframe' | 'shaded' | 'realistic';
  view: 'custom' | 'plan' | 'front' | 'left' | 'right' | 'iso';
  sectionOn: boolean;
  sectionPos: number;
}

export interface DialogState {
  kind: DialogKind;
  data?: Record<string, unknown>;
}

export interface AppState {
  doc: CizDocument;
  toolName: ToolName;
  prompt: string;
  status: string;
  selection: string[];
  hover: string | null;
  viewport: Viewport;
  viewSize: { w: number; h: number };
  mode: Mode;
  settings: Settings;
  theme: 'dark' | 'light';
  view3d: View3DState;
  dialog: DialogState | null;
  contextMenu: { x: number; y: number } | null;
  lastCommand: string | null;
  docVersion: number;
  canUndo: boolean;
  canRedo: boolean;
  cursor: Vec2 | null;
  snapMarker: { p: Vec2; kind: SnapKind } | null;
}

const TOOL_FACTORIES: Record<ToolName, () => Tool> = {
  select: createSelectTool,
  line: createLineTool,
  polyline: createPolylineTool,
  rect: createRectTool,
  circle: createCircleTool,
  arc: createArcTool,
  text: createTextTool,
  dimLinear: createDimLinearTool,
  dimAngular: createDimAngularTool,
  move: () => createTransformTool('move', 'TAŞI'),
  copy: () => createTransformTool('copy', 'KOPYALA'),
  rotate: () => createTransformTool('rotate', 'DÖNDÜR'),
  scale: () => createTransformTool('scale', 'ÖLÇEKLE'),
  offset: createOffsetTool,
  mirror: createMirrorTool,
  furniture: createSelectTool, // placeFurniture seçilen parçayla kurar
  trim: createTrimTool,
  erase: createEraseTool,
  wall: createWallTool,
  slab: createSlabTool,
  roof: createRoofTool,
  box: createBoxTool,
  cylinder: createCylinderTool,
  prism: createPrismTool,
  pushpull: createPushPullTool,
};

/** Komut takma adları -> eylem */
const COMMANDS: Record<string, { tool?: ToolName; action?: string }> = {
  L: { tool: 'line' }, 'ÇİZGİ': { tool: 'line' }, LINE: { tool: 'line' },
  PL: { tool: 'polyline' }, 'ÇOKLU': { tool: 'polyline' }, PLINE: { tool: 'polyline' },
  REC: { tool: 'rect' }, 'DİKDÖRTGEN': { tool: 'rect' }, 'DIKDORTGEN': { tool: 'rect' }, RECT: { tool: 'rect' },
  C: { tool: 'circle' }, 'DAİRE': { tool: 'circle' }, 'DAIRE': { tool: 'circle' }, CIRCLE: { tool: 'circle' },
  A: { tool: 'arc' }, YAY: { tool: 'arc' }, ARC: { tool: 'arc' },
  T: { tool: 'text' }, MT: { tool: 'text' }, 'METİN': { tool: 'text' }, 'METIN': { tool: 'text' }, TEXT: { tool: 'text' },
  DL: { tool: 'dimLinear' }, 'ÖLÇÜ': { tool: 'dimLinear' }, 'OLCU': { tool: 'dimLinear' }, DIM: { tool: 'dimLinear' },
  DA: { tool: 'dimAngular' }, 'AÇI': { tool: 'dimAngular' }, 'ACI': { tool: 'dimAngular' }, DIMANG: { tool: 'dimAngular' },
  M: { tool: 'move' }, 'TAŞI': { tool: 'move' }, 'TASI': { tool: 'move' }, MOVE: { tool: 'move' },
  CO: { tool: 'copy' }, KOPYALA: { tool: 'copy' }, COPY: { tool: 'copy' },
  RO: { tool: 'rotate' }, 'DÖNDÜR': { tool: 'rotate' }, 'DONDER': { tool: 'rotate' }, ROTATE: { tool: 'rotate' },
  S: { tool: 'scale' }, SC: { tool: 'scale' }, 'ÖLÇEKLE': { tool: 'scale' }, 'OLCEKLE': { tool: 'scale' }, SCALE: { tool: 'scale' },
  O: { tool: 'offset' }, OFSET: { tool: 'offset' }, OFFSET: { tool: 'offset' },
  MI: { tool: 'mirror' }, AYNA: { tool: 'mirror' }, AYNALA: { tool: 'mirror' }, MIRROR: { tool: 'mirror' },
  TR: { tool: 'trim' }, KIRP: { tool: 'trim' }, TRIM: { tool: 'trim' },
  E: { tool: 'erase' }, 'SİL': { tool: 'erase' }, 'SIL': { tool: 'erase' }, ERASE: { tool: 'erase' }, DEL: { tool: 'erase' },
  DUVAR: { tool: 'wall' }, WALL: { tool: 'wall' },
  'DÖŞEME': { tool: 'slab' }, 'DOSEME': { tool: 'slab' }, SLAB: { tool: 'slab' },
  'ÇATI': { tool: 'roof' }, 'CATI': { tool: 'roof' }, ROOF: { tool: 'roof' },
  KUTU: { tool: 'box' }, BOX: { tool: 'box' },
  'SİLİNDİR': { tool: 'cylinder' }, 'SILINDIR': { tool: 'cylinder' }, CYL: { tool: 'cylinder' },
  'PRİZMA': { tool: 'prism' }, 'PRIZMA': { tool: 'prism' }, PRISM: { tool: 'prism' },
  PP: { tool: 'pushpull' }, PULL: { tool: 'pushpull' },
  U: { action: 'undo' }, UNDO: { action: 'undo' }, 'GERİ AL': { action: 'undo' }, 'GERI AL': { action: 'undo' },
  REDO: { action: 'redo' }, 'YİNELE': { action: 'redo' }, 'YINELE': { action: 'redo' },
  '2B': { action: 'mode2d' }, '2D': { action: 'mode2d' },
  '3B': { action: 'mode3d' }, '3D': { action: 'mode3d' },
  'YENİ': { action: 'new' }, 'YENI': { action: 'new' }, NEW: { action: 'new' },
  'AÇ': { action: 'open' }, 'AC': { action: 'open' }, OPEN: { action: 'open' },
  KAYDET: { action: 'save' }, SAVE: { action: 'save' },
  'DXFİÇE': { action: 'importDxf' }, 'DXFICE': { action: 'importDxf' }, 'DXF': { action: 'importDxf' },
  'MOBİLYA': { action: 'furniture' }, MOBILYA: { action: 'furniture' },
  METRAJ: { action: 'takeoff' }, 'MALİYET': { action: 'takeoff' }, MALIYET: { action: 'takeoff' },
  PROJELER: { action: 'projects' }, 'PROJELERİM': { action: 'projects' }, PROJELERIM: { action: 'projects' },
  GRUP: { action: 'group' }, GROUP: { action: 'group' }, 'ÇÖZ': { action: 'ungroup' }, 'COZ': { action: 'ungroup' }, UNGROUP: { action: 'ungroup' },
  'ÖRNEK': { action: 'sample' }, ORNEK: { action: 'sample' }, SAMPLE: { action: 'sample' },
};

// Projelerim'den önceki kayıtlar; ilk açılışta projeye çevrilir
const LEGACY_KEYS = ['cizer:doc:onceki', 'cizer:doc'];
const SETTINGS_KEY = 'cizer:settings';
const THEME_KEY = 'cizer:theme';

function defaultSettings(u: Unit): Settings {
  return {
    showGrid: true,
    snapEndpoint: true,
    snapMidpoint: true,
    snapCenter: true,
    snapIntersection: true,
    snapGrid: false,
    ortho: false,
    gridSpacing: defaultGrid(u),
    textHeight: defaultTextHeight(u),
    autosave: true,
  };
}

/** Tarayıcı depolamaya izin vermiyorsa çizimler yalnızca bellekte kalır */
function deviceStorage(): KeyValueStore {
  try {
    localStorage.getItem(SETTINGS_KEY);
    return localStorage;
  } catch {
    const m = new Map<string, string>();
    return { getItem: (k) => m.get(k) ?? null, setItem: (k, x) => void m.set(k, x), removeItem: (k) => void m.delete(k) };
  }
}

export class AppStore {
  state: AppState;
  private history = new History();
  private tool: Tool;
  private listeners = new Set<() => void>();
  version = 0;
  private autosaveTimer: ReturnType<typeof setTimeout> | null = null;
  private autosaveFailed = false;
  readonly projects = new ProjectStore(deviceStorage());
  private commandFocus: ((char?: string) => void) | null = null;

  constructor() {
    const doc = newDocument();
    let settings = defaultSettings(doc.units);
    let theme: 'dark' | 'light' = 'dark';
    try {
      const rawSettings = localStorage.getItem(SETTINGS_KEY);
      if (rawSettings) settings = { ...settings, ...JSON.parse(rawSettings) };
      const rawTheme = localStorage.getItem(THEME_KEY);
      if (rawTheme === 'dark' || rawTheme === 'light') theme = rawTheme;
    } catch {
      // depolama erişilemezse varsayılanlarla devam
    }
    this.state = {
      doc,
      toolName: 'select',
      prompt: '',
      status: '',
      selection: [],
      hover: null,
      viewport: { cx: 0, cy: 0, scale: 3 },
      viewSize: { w: 800, h: 600 },
      mode: '2d',
      settings,
      theme,
      view3d: { camera: 'perspective', renderMode: 'shaded', view: 'iso', sectionOn: false, sectionPos: 0 },
      dialog: null,
      contextMenu: null,
      lastCommand: null,
      docVersion: 0,
      canUndo: false,
      canRedo: false,
      cursor: null,
      snapMarker: null,
    };
    this.tool = createSelectTool();
    this.restoreAutosave();
  }

  // ---------- React bağlantısı ----------

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };

  getVersion = (): number => this.version;

  private notify(): void {
    this.version++;
    for (const l of this.listeners) l();
  }

  private bump(): void {
    this.state.docVersion++;
    this.state.canUndo = this.history.canUndo;
    this.state.canRedo = this.history.canRedo;
    this.notify();
    this.scheduleAutosave();
  }

  // ---------- Araç cephesi (ToolFacade) ----------

  private facade: ToolFacade = {
    doc: () => this.state.doc,
    unit: () => this.state.doc.units,
    textHeight: () => this.state.settings.textHeight,
    selection: () => this.state.selection,
    selectionEntities: () =>
      this.state.selection.map((id) => getEntity(this.state.doc, id)).filter((e): e is Entity => !!e),
    setSelection: (ids) => this.setSelection(ids),
    setHover: (id) => {
      if (this.state.hover !== id) {
        this.state.hover = id;
        this.notify();
      }
    },
    execute: (cmd) => this.execute(cmd),
    setPrompt: (s) => {
      this.state.prompt = s;
      this.notify();
    },
    status: (s) => {
      this.state.status = s;
      this.notify();
    },
    setPreview: (items) => {
      this.preview = items;
      this.notify();
    },
    snap: (raw) => this.applySnap(raw),
    lastSnap: () => this.state.snapMarker,
    ortho: () => this.state.settings.ortho,
    worldTol: (px = 10) => px / this.state.viewport.scale,
    currentLayerId: () => this.state.doc.currentLayerId,
    finishTool: (name) => this.setTool((name ?? 'select') as ToolName),
    openDialog: (kind, data) => this.openDialog(kind, data),
    is3D: () => this.state.mode === '3d',
  };

  preview: PreviewItem[] = [];

  private applySnap(raw: Vec2): Vec2 {
    const s = this.state.settings;
    const res = computeSnap(this.state.doc, {
      raw,
      tol: 10 / this.state.viewport.scale,
      settings: {
        endpoint: s.snapEndpoint,
        midpoint: s.snapMidpoint,
        center: s.snapCenter,
        intersection: s.snapIntersection,
        grid: s.snapGrid,
      },
      gridSpacing: s.gridSpacing,
    });
    this.state.snapMarker = res ? { p: res.point, kind: res.kind } : null;
    return res ? res.point : raw;
  }

  // ---------- Araç yönetimi ----------

  setTool(name: ToolName): void {
    if (this.state.toolName === name && name === 'select') return;
    this.tool.onDeactivate?.();
    this.activate(name, TOOL_FACTORIES[name]());
  }

  private activate(name: ToolName, tool: Tool): void {
    this.tool = tool;
    this.state.toolName = name;
    this.preview = [];
    this.state.snapMarker = null;
    this.state.prompt = '';
    this.tool.onActivate?.(this.facade);
    this.notify();
  }

  /** Kitaplıktan parça yerleştirmeye başlar */
  placeFurniture(itemId: string, rotation: number): void {
    this.closeDialog();
    this.setMode('2d');
    this.tool.onDeactivate?.();
    this.activate('furniture', createFurnitureTool(itemId, rotation));
  }

  groupSelection(): void {
    if (this.state.selection.length < 2) {
      this.setStatus('Gruplamak için en az iki nesne seçin');
      return;
    }
    const groupId = newGroupId(this.state.doc);
    this.execute(batchCmd(this.state.selection.map((id) => setPropsCmd(id, { groupId })), 'Grupla'));
    this.setStatus(`${this.state.selection.length} nesne gruplandı`);
  }

  ungroupSelection(): void {
    const ids = this.facade.selectionEntities().filter((e) => e.groupId).map((e) => e.id);
    if (ids.length === 0) {
      this.setStatus('Seçimde grup yok');
      return;
    }
    this.execute(batchCmd(ids.map((id) => setPropsCmd(id, { groupId: undefined })), 'Grubu Çöz'));
    this.setStatus('Grup çözüldü');
  }

  toolPointerDown(p: Vec2, e: { shift: boolean; ctrl: boolean; alt: boolean; button: number; pointerType: string; pressure: number }): void {
    const q = this.applySnap(p);
    this.tool.onPointerDown?.(this.facade, q, e);
  }

  toolPointerMove(p: Vec2, e: { shift: boolean; ctrl: boolean; alt: boolean; button: number; pointerType: string; pressure: number }): void {
    const q = this.applySnap(p);
    this.state.cursor = q;
    this.tool.onPointerMove?.(this.facade, q, e);
    this.notify();
  }

  toolPointerUp(p: Vec2, e: { shift: boolean; ctrl: boolean; alt: boolean; button: number; pointerType: string; pressure: number }): void {
    const q = this.applySnap(p);
    this.tool.onPointerUp?.(this.facade, q, e);
  }

  toolDoubleClick(p: Vec2, e: { shift: boolean; ctrl: boolean; alt: boolean; button: number; pointerType: string; pressure: number }): void {
    this.tool.onDoubleClick?.(this.facade, p, e);
  }

  // ---------- Komut satırı ----------

  onCommandInput(text: string): void {
    if (this.tool.onText?.(this.facade, text)) {
      this.notify();
      return;
    }
    const key = text.trim().toUpperCase();
    if (!key) {
      // boş Enter: son komutu yinele
      if (this.state.lastCommand) this.onCommandInput(this.state.lastCommand);
      return;
    }
    const cmd = COMMANDS[key];
    if (!cmd) {
      this.setStatus(`Bilinmeyen komut: ${text}`);
      return;
    }
    this.state.lastCommand = text.trim();
    if (cmd.tool) {
      this.setTool(cmd.tool);
    } else if (cmd.action) {
      this.runAction(cmd.action);
    }
    this.notify();
  }

  private runAction(action: string): void {
    switch (action) {
      case 'undo': this.undo(); break;
      case 'redo': this.redo(); break;
      case 'mode2d': this.setMode('2d'); break;
      case 'mode3d': this.setMode('3d'); break;
      case 'new': this.openDialog('new'); break;
      case 'open': this.openFile(); break;
      case 'save': this.saveJSON(); break;
      case 'importDxf': this.openFile('dxf'); break;
      case 'sample': this.loadSample(); break;
      case 'furniture': this.openDialog('furniture'); break;
      case 'takeoff': this.openDialog('takeoff'); break;
      case 'projects': this.openDialog('projects'); break;
      case 'group': this.groupSelection(); break;
      case 'ungroup': this.ungroupSelection(); break;
    }
  }

  // ---------- Klavye ----------

  registerCommandFocus(fn: ((char?: string) => void) | null): void {
    this.commandFocus = fn;
  }

  focusCommandBar(char?: string): void {
    this.commandFocus?.(char);
  }

  onGlobalKeyDown(e: KeyboardEvent): void {
    const target = e.target as HTMLElement | null;
    const inInput = !!target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
    if (inInput) return;

    if (e.ctrlKey || e.metaKey) {
      const k = e.key.toLowerCase();
      if (k === 'z') { this.undo(); e.preventDefault(); }
      else if (k === 'y') { this.redo(); e.preventDefault(); }
      else if (k === 's') { this.saveJSON(); e.preventDefault(); }
      else if (k === 'o') { this.openFile(); e.preventDefault(); }
      else if (k === 'n') { this.openDialog('new'); e.preventDefault(); }
      else if (k === 'a') { this.selectAll(); e.preventDefault(); }
      return;
    }

    if (e.key === 'F7') { this.toggleSetting('showGrid'); e.preventDefault(); return; }
    if (e.key === 'F8') { this.toggleSetting('ortho'); e.preventDefault(); return; }
    if (e.key === 'F9') { this.toggleSetting('snapGrid'); e.preventDefault(); return; }
    if (e.key === 'Delete' || e.key === 'Backspace') { this.deleteSelection(); e.preventDefault(); return; }
    if (e.key === 'Escape') {
      const handled = this.tool.onKey?.(this.facade, 'Escape', { shift: e.shiftKey, ctrl: e.ctrlKey, alt: e.altKey });
      if (!handled) this.setTool('select');
      this.notify();
      return;
    }
    if (e.key === 'Enter') {
      const handled = this.tool.onKey?.(this.facade, 'Enter', { shift: e.shiftKey, ctrl: e.ctrlKey, alt: e.altKey });
      this.notify();
      if (!handled && !this.state.lastCommand) return;
      return;
    }

    // tek harfli geçerli komutlar doğrudan çalışır
    if (e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) {
      const cmd = COMMANDS[e.key.toUpperCase()];
      if (cmd && (cmd.tool || cmd.action)) {
        this.state.lastCommand = e.key.toUpperCase();
        if (cmd.tool) this.setTool(cmd.tool);
        else if (cmd.action) this.runAction(cmd.action);
        this.notify();
        e.preventDefault();
        return;
      }
      // diğer yazdırılabilir karakterler komut satırına gider
      if (e.key !== ' ') {
        this.focusCommandBar(e.key);
        e.preventDefault();
      }
    }
  }

  // ---------- Belge işlemleri ----------

  execute(cmd: Command): void {
    this.history.execute(this.state.doc, cmd);
    this.bump();
  }

  undo(): void {
    const c = this.history.undo(this.state.doc);
    if (c) {
      this.clampSelection();
      this.bump();
      this.setStatus(`Geri alındı: ${c.label}`);
    }
  }

  redo(): void {
    const c = this.history.redo(this.state.doc);
    if (c) {
      this.clampSelection();
      this.bump();
      this.setStatus(`Yinelendi: ${c.label}`);
    }
  }

  private clampSelection(): void {
    this.state.selection = this.state.selection.filter((id) => !!getEntity(this.state.doc, id));
  }

  setSelection(ids: string[]): void {
    this.state.selection = withGroups(this.state.doc, ids.filter((id) => !!getEntity(this.state.doc, id)));
    this.notify();
  }

  selectAll(): void {
    this.state.selection = this.state.doc.entities.filter((e) => {
      const layer = this.state.doc.layers.find((l) => l.id === e.layerId);
      return layer?.visible && !layer.locked;
    }).map((e) => e.id);
    this.notify();
  }

  deleteSelection(): void {
    const ents = this.facade.selectionEntities().filter((e) => {
      const layer = this.state.doc.layers.find((l) => l.id === e.layerId);
      return !layer?.locked;
    });
    if (ents.length === 0) return;
    this.execute(removeEntitiesCmd(ents, 'Sil'));
    this.setSelection([]);
  }

  setStatus(s: string): void {
    this.state.status = s;
    this.notify();
  }

  clearStatus(): void {
    if (this.state.status) {
      this.state.status = '';
      this.notify();
    }
  }

  // ---------- Görünüm (2B) ----------

  setViewSize(w: number, h: number): void {
    this.state.viewSize = { w, h };
  }

  setViewport(vp: Partial<Viewport>): void {
    this.state.viewport = { ...this.state.viewport, ...vp };
    this.notify();
  }

  screenToWorld(p: { x: number; y: number }): Vec2 {
    const { viewport: vp, viewSize } = this.state;
    return v((p.x - viewSize.w / 2) / vp.scale + vp.cx, (viewSize.h / 2 - p.y) / vp.scale + vp.cy);
  }

  worldToScreen(p: Vec2): { x: number; y: number } {
    const { viewport: vp, viewSize } = this.state;
    return { x: (p.x - vp.cx) * vp.scale + viewSize.w / 2, y: viewSize.h / 2 - (p.y - vp.cy) * vp.scale };
  }

  zoomAt(screenPt: { x: number; y: number }, factor: number): void {
    const vp = this.state.viewport;
    const before = this.screenToWorld(screenPt);
    const scale = Math.min(1e7, Math.max(1e-7, vp.scale * factor));
    this.setViewport({ scale });
    const after = this.screenToWorld(screenPt);
    this.setViewport({ cx: vp.cx + (before.x - after.x), cy: vp.cy + (before.y - after.y) });
  }

  panBy(dx: number, dy: number): void {
    const vp = this.state.viewport;
    this.setViewport({ cx: vp.cx - dx / vp.scale, cy: vp.cy + dy / vp.scale });
  }

  fitView(): void {
    const bb = docBBox(this.state.doc);
    const { w, h } = this.state.viewSize;
    if (!bb) {
      this.setViewport({ cx: 0, cy: 0, scale: metersToUnit(1, this.state.doc.units) * 3 });
      return;
    }
    const bw = Math.max(bb.max.x - bb.min.x, 1e-6);
    const bh = Math.max(bb.max.y - bb.min.y, 1e-6);
    const scale = Math.min(w / bw, h / bh) * 0.8;
    this.setViewport({
      cx: (bb.min.x + bb.max.x) / 2,
      cy: (bb.min.y + bb.max.y) / 2,
      scale: Math.max(Math.min(scale, 1e6), 1e-6),
    });
  }

  setMode(mode: Mode): void {
    this.state.mode = mode;
    if (mode === '2d' && this.state.toolName === 'pushpull') this.setTool('select');
    this.notify();
  }

  // ---------- 3B görünüm durumu ----------

  set3D(patch: Partial<View3DState>): void {
    this.state.view3d = { ...this.state.view3d, ...patch };
    this.notify();
  }

  // ---------- Ayarlar ----------

  toggleSetting(key: keyof Settings): void {
    const cur = this.state.settings[key];
    if (typeof cur === 'boolean') {
      (this.state.settings as unknown as Record<string, boolean>)[key] = !cur;
      this.saveSettings();
      this.notify();
    }
  }

  updateSettings(patch: Partial<Settings>): void {
    this.state.settings = { ...this.state.settings, ...patch };
    this.saveSettings();
    this.notify();
  }

  setTheme(theme: 'dark' | 'light'): void {
    this.state.theme = theme;
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch { /* yoksay */ }
    this.notify();
  }

  private saveSettings(): void {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.state.settings));
    } catch { /* yoksay */ }
  }

  // ---------- Katmanlar ----------

  addLayer(): void {
    this.execute(addLayerCmd(this.layerColorIndex()));
  }

  private layerColorIndex(): number {
    return this.state.doc.layers.length % LAYER_PALETTE.length;
  }

  updateLayer(id: string, patch: Record<string, unknown>): void {
    this.execute(updateLayerCmd(id, patch));
  }

  removeLayer(id: string): void {
    this.execute(removeLayerCmd(id));
    this.clampSelection();
  }

  setCurrentLayer(id: string): void {
    this.state.doc.currentLayerId = id;
    this.notify();
  }

  setDocProps(patch: Record<string, unknown>): void {
    this.execute(setDocPropsCmd(patch));
  }

  // ---------- Dosya işlemleri ----------

  newDocument(): void {
    if (!this.keepPrevious()) return;
    this.state.doc = newDocument();
    this.history.clear();
    this.state.selection = [];
    this.state.dialog = null;
    this.state.settings.gridSpacing = defaultGrid(this.state.doc.units);
    this.state.settings.textHeight = defaultTextHeight(this.state.doc.units);
    this.saveSettings();
    this.setTool('select');
    this.fitView();
    this.bump();
    this.setStatus('Yeni çizim oluşturuldu');
  }

  loadDocumentText(text: string): void {
    const { doc, warnings } = parseDocument(text);
    this.replaceDoc(doc, warnings);
  }

  importDXFText(text: string): void {
    const { doc, warnings } = importDXF(text);
    this.replaceDoc(doc, warnings);
  }

  loadTemplate(id: string): void {
    const template = TEMPLATES.find((t) => t.id === id);
    if (!template) return;
    if (this.replaceDoc(template.create(), [])) this.setStatus(`${template.name} şablonu açıldı`);
  }

  /** Örnek 2+1 daire planını yükler (duvar/döşeme/çatı katıları dahil) */
  loadSample(): void {
    if (this.replaceDoc(createSampleDoc(), [])) this.setStatus('Örnek plan yüklendi — 3B görünümü deneyin (3B sekmesi)');
  }

  /** Açık çizimi Projelerim'e yazar ve bağını koparır; sıradaki belge yeni proje olur */
  private keepPrevious(): boolean {
    if (this.autosaveTimer) clearTimeout(this.autosaveTimer);
    try {
      this.saveProject();
      this.projects.setActive(null);
      return true;
    } catch {
      this.closeDialog();
      this.setStatus('Açık çizim saklanamadı (depolama dolu). Önce dosyaya kaydedin veya Projelerim\'den çizim silin.');
      return false;
    }
  }

  private saveProject(): void {
    const id = this.projects.activeId;
    if (!id && this.state.doc.entities.length === 0) return;
    this.projects.setActive(this.projects.save(id, this.state.doc));
  }

  openProject(id: string): void {
    if (id === this.projects.activeId) {
      this.closeDialog();
      return;
    }
    try {
      const doc = this.projects.load(id);
      if (!doc) throw new Error('Çizim bulunamadı');
      if (this.replaceDoc(doc, [])) this.projects.setActive(id);
    } catch (err) {
      this.setStatus(`Hata: ${(err as Error).message}`);
    }
  }

  duplicateProject(id: string): void {
    try {
      if (id === this.projects.activeId) this.saveProject();
      this.projects.duplicate(id);
      this.setStatus('Çizim kopyalandı');
    } catch (err) {
      this.setStatus(`Kopyalanamadı: ${(err as Error).message}`);
    }
  }

  removeProject(id: string): void {
    if (id === this.projects.activeId) return;
    this.projects.remove(id);
    this.setStatus('Çizim silindi');
  }

  private replaceDoc(doc: CizDocument, warnings: string[]): boolean {
    if (!this.keepPrevious()) return false;
    this.state.doc = doc;
    this.history.clear();
    this.state.selection = [];
    this.state.dialog = null;
    this.state.settings.gridSpacing = defaultGrid(doc.units);
    this.saveSettings();
    this.setTool('select');
    this.fitView();
    this.bump();
    this.setStatus(warnings.length ? warnings.join(' | ') : 'Çizim yüklendi');
    return true;
  }

  async saveJSON(): Promise<void> {
    const text = serializeDocument(this.state.doc);
    const ok = await getPlatformIO().saveBlob(new Blob([text], { type: 'application/json' }), `${fileName(this.state.doc)}.cizer.json`);
    this.setStatus(ok ? 'JSON olarak kaydedildi' : 'Kaydetme iptal edildi');
  }

  async openFile(kind?: 'json' | 'dxf'): Promise<void> {
    const accept = kind === 'dxf' ? '.dxf' : '.cizer.json,.json,.dxf';
    const file = await getPlatformIO().openTextFile(accept);
    if (!file) return;
    try {
      if (file.name.toLowerCase().endsWith('.dxf')) this.importDXFText(file.text);
      else this.loadDocumentText(file.text);
    } catch (err) {
      this.setStatus(`Hata: ${(err as Error).message}`);
    }
  }

  async exportFile(format: 'svg' | 'pdf' | 'dxf' | 'png' | 'obj' | 'gltf', pngCanvas?: HTMLCanvasElement): Promise<void> {
    const doc = this.state.doc;
    const io = getPlatformIO();
    try {
      switch (format) {
        case 'svg': {
          const text = exportSVG(doc);
          await io.saveBlob(new Blob([text], { type: 'image/svg+xml' }), `${fileName(doc)}.svg`);
          break;
        }
        case 'pdf': {
          const data = exportPDF(doc);
          await io.saveBlob(new Blob([data as BlobPart], { type: 'application/pdf' }), `${fileName(doc)}.pdf`);
          break;
        }
        case 'dxf': {
          const text = exportDXF(doc);
          await io.saveBlob(new Blob([text], { type: 'application/dxf' }), `${fileName(doc)}.dxf`);
          break;
        }
        case 'png': {
          if (!pngCanvas) throw new Error('PNG dışa aktarımı için 2B görünüm gerekli');
          const blob = await new Promise<Blob | null>((resolve) => pngCanvas.toBlob(resolve, 'image/png'));
          if (blob) await io.saveBlob(blob, `${fileName(doc)}.png`);
          else throw new Error('PNG oluşturulamadı');
          break;
        }
        case 'obj': {
          const text = exportOBJ(doc);
          await io.saveBlob(new Blob([text], { type: 'text/plain' }), `${fileName(doc)}.obj`);
          break;
        }
        case 'gltf': {
          const text = exportGLTF(doc);
          await io.saveBlob(new Blob([text], { type: 'model/gltf+json' }), `${fileName(doc)}.gltf`);
          break;
        }
      }
      this.setStatus(`${format.toUpperCase()} olarak dışa aktarıldı`);
    } catch (err) {
      this.setStatus(`Dışa aktarma hatası: ${(err as Error).message}`);
    }
  }

  // ---------- Diyaloglar ----------

  openDialog(kind: DialogKind, data?: Record<string, unknown>): void {
    this.state.dialog = { kind, data };
    this.notify();
  }

  closeDialog(): void {
    this.state.dialog = null;
    this.notify();
  }

  confirmDialog(values: Record<string, unknown>): void {
    const d = this.state.dialog;
    if (!d) return;
    const doc = this.state.doc;
    try {
      if (d.kind === 'wall') {
        const ids = (d.data?.ids as string[]) ?? [];
        const solids = createWallsFromSelection(doc, ids, {
          height: num(values.height, 3),
          thickness: num(values.thickness, 0.25),
          baseZ: num(values.baseZ, 0),
          color: str(values.color, '#b7bfca'),
        });
        if (solids.length === 0) throw new Error('Duvar oluşturulamadı');
        this.execute(addEntitiesCmd(solids, 'Duvar'));
        this.setStatus(`${solids.length} duvar oluşturuldu`);
        this.setMode('3d');
      } else if (d.kind === 'slab' || d.kind === 'roof') {
        const ids = (d.data?.ids as string[]) ?? [];
        const solids = createSlabsFromSelection(doc, ids, d.kind, {
          height: num(values.height, d.kind === 'slab' ? 0.2 : 0.25),
          baseZ: num(values.baseZ, 0),
          color: str(values.color, '#b7bfca'),
        });
        if (solids.length === 0) throw new Error('Katı oluşturulamadı');
        this.execute(addEntitiesCmd(solids, d.kind === 'slab' ? 'Döşeme' : 'Çatı'));
        this.setStatus(`${solids.length} ${d.kind === 'slab' ? 'döşeme' : 'çatı'} oluşturuldu`);
        this.setMode('3d');
      } else if (d.kind === 'primitive') {
        const kind = (d.data?.kind as 'box' | 'cylinder' | 'prism') ?? 'box';
        const at = (d.data?.at as Vec2) ?? v(0, 0);
        const solid = createPrimitive(doc, kind, at, {
          width: num(values.width, 1),
          depth: num(values.depth, 1),
          radius: num(values.radius, 0.5),
          height: num(values.height, 1),
          sides: num(values.sides, 6),
          color: str(values.color, '#b7bfca'),
          baseZ: num(values.baseZ, 0),
        });
        this.execute(addEntitiesCmd([solid], solid.name ?? 'Katı'));
        this.setMode('3d');
      } else if (d.kind === 'new') {
        this.newDocument();
        return;
      }
      this.closeDialog();
    } catch (err) {
      this.setStatus(`Hata: ${(err as Error).message}`);
    }
  }

  // ---------- Bağlam menüsü ----------

  openContextMenu(x: number, y: number): void {
    this.state.contextMenu = { x, y };
    this.notify();
  }

  closeContextMenu(): void {
    if (this.state.contextMenu) {
      this.state.contextMenu = null;
      this.notify();
    }
  }

  /** sağ tık: araç aktifse Enter gibi davran, değilse menü aç */
  rightClick(): void {
    if (this.state.toolName !== 'select') {
      const handled = this.tool.onKey?.(this.facade, 'Enter', { shift: false, ctrl: false, alt: false });
      if (handled) {
        this.notify();
        return;
      }
    }
    // menü bileşeni tarafından render edilir
  }

  // ---------- Otomatik kaydetme ----------

  private scheduleAutosave(): void {
    if (!this.state.settings.autosave) return;
    if (this.autosaveTimer) clearTimeout(this.autosaveTimer);
    this.autosaveTimer = setTimeout(() => this.autosaveNow(), 600);
  }

  private autosaveNow(): void {
    try {
      this.saveProject();
      this.autosaveFailed = false;
    } catch {
      // Her değişiklikte değil, ilk başarısızlıkta uyar
      if (!this.autosaveFailed) this.setStatus('Otomatik kayıt yapılamadı (depolama dolu olabilir). Çizimi dosyaya kaydedin.');
      this.autosaveFailed = true;
    }
  }

  private restoreAutosave(): void {
    try {
      for (const key of LEGACY_KEYS) {
        const raw = localStorage.getItem(key);
        if (!raw) continue;
        const { doc } = parseDocument(raw);
        if (doc.entities.length > 0) this.projects.setActive(this.projects.save(null, doc));
        localStorage.removeItem(key);
      }
    } catch { /* taşınamayan eski kayıt yerinde kalır */ }
    try {
      const id = this.projects.activeId;
      const doc = id ? this.projects.load(id) : null;
      if (doc) {
        this.state.doc = doc;
        if (doc.entities.length > 0) this.state.status = 'Otomatik kayıt geri yüklendi';
      }
    } catch {
      this.projects.setActive(null); // bozuk kaydın üstüne yazılmaz
    }
  }
}

function fileName(doc: CizDocument): string {
  return (doc.name || 'cizer').replace(/[^\wğüşöçıİĞÜŞÖÇ\- ]/g, '_').replace(/\s+/g, '_');
}

const num = (x: unknown, d: number): number => {
  const n = typeof x === 'number' ? x : parseFloat(String(x));
  return Number.isFinite(n) ? n : d;
};

const str = (x: unknown, d: string): string => (typeof x === 'string' && x ? x : d);

export const store = new AppStore();

/** React bileşenleri için mağaza aboneliği */
export function useApp(): AppStore {
  useSyncExternalStore(store.subscribe, store.getVersion, store.getVersion);
  return store;
}
