// Komut deseni: her değişiklik geri alınabilir bir komutla yapılır
import { CizDocument, Entity, Layer, newLayer } from '../document/types';
import { cloneEntity } from '../document/ops';

export interface Command {
  label: string;
  exec(doc: CizDocument): void;
  undo(doc: CizDocument): void;
}

export function addEntitiesCmd(entities: Entity[], label = 'Ekle'): Command {
  const snapshot = entities.map(cloneEntity);
  return {
    label,
    exec(doc) {
      doc.entities.push(...snapshot.map(cloneEntity));
    },
    undo(doc) {
      const ids = new Set(snapshot.map((e) => e.id));
      doc.entities = doc.entities.filter((e) => !ids.has(e.id));
    },
  };
}

export function removeEntitiesCmd(entities: Entity[], label = 'Sil'): Command {
  const ids = new Set(entities.map((e) => e.id));
  let before: Entity[] = [];
  return {
    label,
    exec(doc) {
      before = doc.entities;
      doc.entities = doc.entities.filter((e) => !ids.has(e.id));
    },
    undo(doc) {
      doc.entities = before; // çizim sırası da geri gelsin
    },
  };
}

/** Önce/sonra anlık görüntüleriyle varlık değiştirme (taşı, döndür, özellik...) */
export function replaceEntitiesCmd(before: Entity[], after: Entity[], label = 'Değiştir'): Command {
  const b = before.map(cloneEntity);
  const a = after.map(cloneEntity);
  return {
    label,
    exec(doc) {
      apply(doc, a);
    },
    undo(doc) {
      apply(doc, b);
    },
  };
}

function apply(doc: CizDocument, list: Entity[]): void {
  const map = new Map(list.map((e) => [e.id, cloneEntity(e)]));
  doc.entities = doc.entities.map((e) => map.get(e.id) ?? e);
}

/** Tek varlıkta özellik değişikliği (undo'lanabilir) */
export function setPropsCmd(id: string, patch: Record<string, unknown>, label = 'Özellik'): Command {
  let before: Entity | null = null;
  let after: Entity | null = null;
  return {
    label,
    exec(doc) {
      const e = doc.entities.find((x) => x.id === id);
      if (!e) return;
      before = cloneEntity(e);
      after = { ...cloneEntity(e), ...patch } as Entity;
      apply(doc, [after]);
    },
    undo(doc) {
      if (before) apply(doc, [before]);
    },
  };
}

export function batchCmd(cmds: Command[], label = 'Toplu'): Command {
  const list = cmds.filter(Boolean);
  return {
    label,
    exec(doc) {
      for (const c of list) c.exec(doc);
    },
    undo(doc) {
      for (const c of [...list].reverse()) c.undo(doc);
    },
  };
}

export function setDocPropsCmd(patch: Partial<CizDocument>, label = 'Belge'): Command {
  let before: Partial<CizDocument> | null = null;
  return {
    label,
    exec(doc) {
      before = {};
      for (const k of Object.keys(patch)) (before as Record<string, unknown>)[k] = (doc as unknown as Record<string, unknown>)[k];
      Object.assign(doc, patch);
    },
    undo(doc) {
      if (before) Object.assign(doc, before);
    },
  };
}

export function addLayerCmd(colorIndex: number, label = 'Katman Ekle'): Command {
  let created: Layer | null = null;
  return {
    label,
    exec(doc) {
      // Yinelemede aynı kimlik kullanılır; sonraki komutlar bu katmana bağlı olabilir
      created ??= newLayer(`L${doc.nextId++}`, `Katman ${doc.layers.length}`, colorIndex);
      doc.layers.push(created);
    },
    undo(doc) {
      if (!created) return;
      doc.layers = doc.layers.filter((l) => l.id !== created!.id);
      if (doc.currentLayerId === created.id) doc.currentLayerId = doc.layers[0].id;
    },
  };
}

export function updateLayerCmd(id: string, patch: Partial<Layer>, label = 'Katman Güncelle'): Command {
  let before: Partial<Layer> | null = null;
  return {
    label,
    exec(doc) {
      const l = doc.layers.find((x) => x.id === id);
      if (!l) return;
      before = { ...l };
      Object.assign(l, patch);
    },
    undo(doc) {
      const l = doc.layers.find((x) => x.id === id);
      if (l && before) Object.assign(l, before);
    },
  };
}

export function removeLayerCmd(id: string, label = 'Katman Sil'): Command {
  let before: Pick<CizDocument, 'layers' | 'entities' | 'currentLayerId'> | null = null;
  return {
    label,
    exec(doc) {
      before = null;
      if (doc.layers.length <= 1 || !doc.layers.some((l) => l.id === id)) return;
      before = { layers: doc.layers, entities: doc.entities, currentLayerId: doc.currentLayerId };
      doc.entities = doc.entities.filter((e) => e.layerId !== id);
      doc.layers = doc.layers.filter((l) => l.id !== id);
      if (doc.currentLayerId === id) doc.currentLayerId = doc.layers[0].id;
    },
    undo(doc) {
      if (!before) return;
      const { currentLayerId } = doc;
      Object.assign(doc, before); // katman ve çizim sırası da geri gelsin
      if (before.currentLayerId !== id) doc.currentLayerId = currentLayerId;
    },
  };
}

/** Geçmişi yöneten geri al / yinele yığını */
export class History {
  private undoStack: Command[] = [];
  private redoStack: Command[] = [];
  private limit = 200;

  execute(doc: CizDocument, cmd: Command): void {
    cmd.exec(doc);
    this.undoStack.push(cmd);
    if (this.undoStack.length > this.limit) this.undoStack.shift();
    this.redoStack = [];
  }

  undo(doc: CizDocument): Command | null {
    const cmd = this.undoStack.pop();
    if (!cmd) return null;
    cmd.undo(doc);
    this.redoStack.push(cmd);
    return cmd;
  }

  redo(doc: CizDocument): Command | null {
    const cmd = this.redoStack.pop();
    if (!cmd) return null;
    cmd.exec(doc);
    this.undoStack.push(cmd);
    return cmd;
  }

  clear(): void {
    this.undoStack = [];
    this.redoStack = [];
  }

  get canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  get canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  get lastLabel(): string {
    return this.undoStack.length ? this.undoStack[this.undoStack.length - 1].label : '';
  }
}
