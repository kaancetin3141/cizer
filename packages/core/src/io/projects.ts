// Projelerim: çizimler cihazda, her biri kendi anahtarında saklanır
import { CizDocument } from '../document/types';
import { parseDocument } from './json';

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface ProjectMeta {
  id: string;
  name: string;
  updatedAt: number;
}

const INDEX_KEY = 'cizer:projeler';
const ACTIVE_KEY = 'cizer:proje:etkin';
const docKey = (id: string): string => `cizer:proje:${id}`;

export class ProjectStore {
  constructor(private kv: KeyValueStore) {}

  /** En son değişen başta */
  list(): ProjectMeta[] {
    try {
      const raw = JSON.parse(this.kv.getItem(INDEX_KEY) ?? '[]') as ProjectMeta[];
      if (!Array.isArray(raw)) return [];
      return raw.filter((p) => p && typeof p.id === 'string').sort((a, b) => b.updatedAt - a.updatedAt);
    } catch {
      return [];
    }
  }

  get activeId(): string | null {
    return this.kv.getItem(ACTIVE_KEY);
  }

  setActive(id: string | null): void {
    if (id) this.kv.setItem(ACTIVE_KEY, id);
    else this.kv.removeItem(ACTIVE_KEY);
  }

  /** Yer yoksa hata fırlatır; eski kopya bozulmaz */
  save(id: string | null, doc: CizDocument, now = Date.now()): string {
    const list = this.list();
    const key = id ?? this.freeId(list, now);
    this.kv.setItem(docKey(key), JSON.stringify({ magic: 'cizer', version: 1, doc }));
    const meta = { id: key, name: doc.name || 'Adsız Çizim', updatedAt: now };
    this.kv.setItem(INDEX_KEY, JSON.stringify([meta, ...list.filter((p) => p.id !== key)]));
    return key;
  }

  load(id: string): CizDocument | null {
    const raw = this.kv.getItem(docKey(id));
    return raw ? parseDocument(raw).doc : null;
  }

  duplicate(id: string, now = Date.now()): string | null {
    const doc = this.load(id);
    if (!doc) return null;
    doc.name = `${doc.name} (kopya)`;
    return this.save(null, doc, now);
  }

  remove(id: string): void {
    this.kv.setItem(INDEX_KEY, JSON.stringify(this.list().filter((p) => p.id !== id)));
    this.kv.removeItem(docKey(id));
    if (this.activeId === id) this.setActive(null);
  }

  private freeId(list: ProjectMeta[], now: number): string {
    let n = now;
    while (list.some((p) => p.id === n.toString(36))) n++;
    return n.toString(36);
  }
}
