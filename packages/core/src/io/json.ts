// JSON kaydet/aç (kendi formatı)
import { CizDocument, newDocument, DEFAULT_LAYER_COLOR, LAYER_PALETTE } from '../document/types';

const MAGIC = 'cizer';

interface SaveFile {
  magic: string;
  version: number;
  doc: CizDocument;
}

export function serializeDocument(doc: CizDocument): string {
  const file: SaveFile = { magic: MAGIC, version: 1, doc };
  return JSON.stringify(file, null, 2);
}

export function parseDocument(text: string): { doc: CizDocument; warnings: string[] } {
  const warnings: string[] = [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('Geçersiz JSON dosyası');
  }
  const obj = parsed as Partial<SaveFile> & Partial<CizDocument>;
  // iki biçim desteklenir: {magic, doc} sarmalayıcı veya doğrudan belge
  const raw = (obj as { doc?: unknown }).doc ?? obj;
  const d = raw as Partial<CizDocument>;
  if (!d || typeof d !== 'object' || !Array.isArray(d.layers) || !Array.isArray(d.entities)) {
    throw new Error('Bu dosya bir Çizer çizimi değil');
  }
  const doc: CizDocument = {
    version: d.version ?? 1,
    name: typeof d.name === 'string' ? d.name : 'Adsız Çizim',
    units: d.units === 'mm' || d.units === 'cm' || d.units === 'm' ? d.units : 'm',
    scale: typeof d.scale === 'number' && d.scale > 0 ? d.scale : 100,
    layers: d.layers.map((l, i) => ({
      id: l.id ?? `L${i}`,
      name: l.name ?? `Katman ${i}`,
      color: l.color ?? DEFAULT_LAYER_COLOR,
      lineWidth: l.lineWidth ?? 1,
      visible: l.visible ?? true,
      locked: l.locked ?? false,
    })),
    currentLayerId: d.currentLayerId ?? d.layers[0]?.id ?? 'L0',
    entities: d.entities.filter((e) => e && typeof e.id === 'string' && typeof e.type === 'string'),
    nextId: typeof d.nextId === 'number' ? d.nextId : 1,
  };
  // benzersiz kimlik garantisi
  const ids = new Set<string>();
  let maxId = 0;
  for (const e of doc.entities) {
    while (ids.has(e.id)) {
      e.id = `e${doc.nextId++}`;
    }
    ids.add(e.id);
    const m = /^e(\d+)$/.exec(e.id);
    if (m) maxId = Math.max(maxId, parseInt(m[1], 10));
  }
  doc.nextId = Math.max(doc.nextId, maxId + 1);
  if (doc.layers.length === 0) {
    doc.layers = newDocument().layers;
    doc.currentLayerId = doc.layers[0].id;
  }
  if (!doc.layers.some((l) => l.id === doc.currentLayerId)) {
    doc.currentLayerId = doc.layers[0].id;
  }
  if (warnings.length) warnings.push('Bazı alanlar varsayılanlara çevrildi');
  return { doc, warnings };
}
