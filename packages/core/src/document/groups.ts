// Gruplar: aynı groupId'yi taşıyan varlıklar birlikte seçilir (ör. mobilya sembolleri)
import { CizDocument, Entity } from './types';

/** Verilen kimlikleri, ait oldukları grupların tüm üyeleriyle genişletir */
export function withGroups(doc: CizDocument, ids: string[]): string[] {
  const wanted = new Set(ids);
  const groups = new Set<string>();
  for (const e of doc.entities) if (e.groupId && wanted.has(e.id)) groups.add(e.groupId);
  if (groups.size === 0) return ids;
  for (const e of doc.entities) if (e.groupId && groups.has(e.groupId)) wanted.add(e.id);
  return [...wanted];
}

export function newGroupId(doc: CizDocument): string {
  return `g${doc.nextId++}`;
}

/** Kopyalara yeni kimlik verir; kopya grup aslına bağlı kalmaz */
export function assignNewIds(doc: CizDocument, clones: Entity[]): Entity[] {
  const map = new Map<string, string>();
  for (const c of clones) {
    c.id = `e${doc.nextId++}`;
    if (!c.groupId) continue;
    let next = map.get(c.groupId);
    if (!next) map.set(c.groupId, (next = newGroupId(doc)));
    c.groupId = next;
  }
  return clones;
}
