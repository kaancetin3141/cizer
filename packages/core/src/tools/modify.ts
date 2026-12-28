// Düzenleme araçları: seçim, taşı, kopyala, döndür, ölçekle, ofset, kırp, sil
import { add, angleOf, dist, norm, sub, v, Vec2 } from '../geometry/vec2';
import { Entity } from '../document/types';
import { hitDistance, pickEntity, selectInRect } from '../geometry/hit';
import { mirrorEntity, offsetEntity, transformEntity, trimEntity } from '../document/ops';
import { assignNewIds, withGroups } from '../document/groups';
import { createFurniture, FURNITURE } from '../io/furniture';
import { addEntitiesCmd, batchCmd, removeEntitiesCmd, replaceEntitiesCmd } from '../commands/index';
import { snapAngle15 } from './snap';
import { parseAngleInput, parseNumber, parsePointInput, PointerInfo, Tool, ToolFacade } from './base';
import { applyOrtho } from './draw';

/** Shift ile tıklama: nesneyi grubuyla birlikte seçime ekler veya çıkarır */
function toggleHit(f: ToolFacade, id: string): string[] {
  const sel = f.selection();
  if (!sel.includes(id)) return [...sel, id];
  const out = new Set(withGroups(f.doc(), [id]));
  return sel.filter((i) => !out.has(i));
}

// ---------- SEÇİM ----------

export function createSelectTool(): Tool {
  let dragStart: Vec2 | null = null;
  let dragCur: Vec2 | null = null;
  let downHitId: string | null = null;

  const windowPreview = (f: ToolFacade): void => {
    if (dragStart && dragCur && dist(dragStart, dragCur) > f.worldTol(4)) {
      f.setPreview([{ kind: 'rect', a: dragStart, b: dragCur }]);
    } else {
      f.setPreview([]);
    }
  };

  return {
    name: 'select',
    onActivate(f) {
      dragStart = null;
      dragCur = null;
      f.setPrompt('SEÇ — Nesneyi tıklayın veya pencere çizin:');
      f.setPreview([]);
    },
    onPointerDown(f, p, e) {
      if (e.button !== 0) return;
      dragStart = p;
      dragCur = p;
      const hit = pickEntity(f.doc(), p, f.worldTol(10), { excludeLocked: true });
      downHitId = hit?.id ?? null;
      if (hit) {
        const sel = f.selection();
        if (e.shift) {
          f.setSelection(toggleHit(f, hit.id));
        } else if (!sel.includes(hit.id)) {
          f.setSelection([hit.id]);
        }
      }
    },
    onPointerMove(f, p) {
      dragCur = p;
      const hit = pickEntity(f.doc(), p, f.worldTol(10), { excludeLocked: true });
      f.setHover(hit?.id ?? null);
      windowPreview(f);
    },
    onPointerUp(f, p, e) {
      if (e.button !== 0 || !dragStart) return;
      const moved = dist(dragStart, p) > f.worldTol(6);
      if (moved) {
        const crossing = p.x < dragStart.x;
        const ids = selectInRect(f.doc(), dragStart, p, crossing);
        if (e.shift) {
          const cur = f.selection();
          f.setSelection([...new Set([...cur, ...ids])]);
        } else {
          f.setSelection(ids);
        }
      } else if (!downHitId && !e.shift) {
        f.setSelection([]);
      }
      dragStart = null;
      dragCur = null;
      f.setPreview([]);
    },
    onKey(f, key) {
      if (key === 'Escape') {
        f.setSelection([]);
        return true;
      }
      if (key === 'Enter') {
        return false; // son komutu yinele (mağaza halleder)
      }
      return false;
    },
    awaitingInput: () => false,
  };
}

// ---------- Dönüşüm araçları için ortak iskelet ----------

interface TransformState {
  phase: 'select' | 'base' | 'target';
  base: Vec2 | null;
  cursor: Vec2 | null;
  angle: number;
  factor: number;
}

function selectionPhaseClick(f: ToolFacade, p: Vec2, e: PointerInfo): void {
  const hit = pickEntity(f.doc(), p, f.worldTol(10), { excludeLocked: true });
  if (hit) {
    if (e.shift) {
      f.setSelection(toggleHit(f, hit.id));
    } else {
      f.setSelection([hit.id]);
    }
  } else if (!e.shift) {
    f.setSelection([]);
  }
}

function createTransformTool(
  name: 'move' | 'copy' | 'rotate' | 'scale',
  label: string,
): Tool {
  const st: TransformState = { phase: 'select', base: null, cursor: null, angle: 0, factor: 1 };

  const currentTransform = (): { move?: Vec2; rotate?: { center: Vec2; angle: number }; scale?: { center: Vec2; factor: number } } => {
    if (!st.base || !st.cursor) return {};
    if (name === 'move' || name === 'copy') return { move: sub(st.cursor, st.base) };
    if (name === 'rotate') return { rotate: { center: st.base, angle: st.angle } };
    return { scale: { center: st.base, factor: Math.max(1e-4, st.factor) } };
  };

  const preview = (f: ToolFacade): void => {
    if (st.phase !== 'target' || !st.base || !st.cursor) {
      f.setPreview([]);
      return;
    }
    const ents = f.selectionEntities().map((e) => transformEntity(e, currentTransform()));
    if (name === 'copy') {
      f.setPreview([{ kind: 'entities', entities: ents }]);
    } else {
      f.setPreview([{ kind: 'entities', entities: ents }]);
    }
  };

  const promptFor = (f: ToolFacade): void => {
    if (st.phase === 'select') f.setPrompt(`${label} — Nesneleri seçin, Enter ile onaylayın:`);
    else if (st.phase === 'base') f.setPrompt(`${label} — Taban noktası:`);
    else if (st.phase === 'target') {
      if (name === 'move') f.setPrompt(`${label} — Hedef nokta (mesafe girebilirsiniz):`);
      if (name === 'copy') f.setPrompt(`${label} — Hedef nokta (mesafe girebilirsiniz):`);
      if (name === 'rotate') f.setPrompt(`${label} — Döndürme açısı (derece girebilirsiniz):`);
      if (name === 'scale') f.setPrompt(`${label} — Ölçek katsayısı (sayı girebilirsiniz):`);
    }
  };

  const commit = (f: ToolFacade): void => {
    const src = f.selectionEntities();
    if (!st.base || src.length === 0) return;
    if (name === 'copy') {
      const clones = assignNewIds(f.doc(), src.map((e) => transformEntity(e, currentTransform())));
      f.execute(addEntitiesCmd(clones, 'Kopyala'));
      f.setSelection(clones.map((c) => c.id));
    } else {
      const after = src.map((e) => transformEntity(e, currentTransform()));
      f.execute(replaceEntitiesCmd(src, after, label));
    }
    st.phase = 'select';
    st.base = null;
    st.cursor = null;
    f.setPreview([]);
    promptFor(f);
  };

  const updateTarget = (f: ToolFacade, p: Vec2, shift: boolean): void => {
    if (!st.base) return;
    if (name === 'move' || name === 'copy') {
      st.cursor = applyOrtho(f, p, st.base);
    } else if (name === 'rotate') {
      let a = angleOf(sub(p, st.base));
      if (shift || f.ortho()) a = snapAngle15(a);
      st.angle = a;
      st.cursor = add(st.base, v(Math.cos(a), Math.sin(a)));
    } else {
      st.factor = Math.max(1e-4, dist(p, st.base));
      st.cursor = p;
    }
    preview(f);
  };

  return {
    name,
    onActivate(f) {
      st.phase = f.selectionEntities().length > 0 ? 'base' : 'select';
      st.base = null;
      st.cursor = null;
      promptFor(f);
      f.setPreview([]);
    },
    onPointerDown(f, p, e) {
      if (e.button !== 0) return;
      if (st.phase === 'select') {
        selectionPhaseClick(f, p, e);
        promptFor(f);
        return;
      }
      if (st.phase === 'base') {
        st.base = p;
        st.phase = 'target';
        st.cursor = p;
        promptFor(f);
        return;
      }
      updateTarget(f, p, e.shift);
      commit(f);
    },
    onPointerMove(f, p, e) {
      if (st.phase === 'target') {
        updateTarget(f, p, e.shift);
      } else if (st.phase === 'base' && f.selectionEntities().length) {
        const hit = pickEntity(f.doc(), p, f.worldTol(10), { excludeLocked: true });
        f.setHover(hit?.id ?? null);
      }
    },
    onText(f, text) {
      if (st.phase === 'select') {
        return false;
      }
      if (st.phase === 'base') {
        const pt = parsePointInput(text, null);
        if (pt) {
          st.base = pt.point;
          st.phase = 'target';
          st.cursor = pt.point;
          promptFor(f);
          return true;
        }
        return false;
      }
      // hedef fazı
      const num = parseNumber(text);
      if (num != null && st.base) {
        if (name === 'rotate') {
          st.angle = (num * Math.PI) / 180;
          st.cursor = add(st.base, v(Math.cos(st.angle), Math.sin(st.angle)));
          commit(f);
          return true;
        }
        if (name === 'scale') {
          st.factor = num;
          st.cursor = add(st.base, v(num, 0));
          commit(f);
          return true;
        }
        // move/copy: imleç yönünde mesafe
        const dir = st.cursor && dist(st.cursor, st.base) > 1e-9 ? norm(sub(st.cursor, st.base)) : v(1, 0);
        st.cursor = applyOrtho(f, add(st.base, { x: dir.x * num, y: dir.y * num }), st.base);
        commit(f);
        return true;
      }
      const ang = parseAngleInput(text);
      if (ang != null && name === 'rotate' && st.base) {
        st.angle = ang;
        st.cursor = add(st.base, v(Math.cos(ang), Math.sin(ang)));
        commit(f);
        return true;
      }
      const pt = parsePointInput(text, st.base);
      if (pt && st.base) {
        st.cursor = applyOrtho(f, pt.point, st.base);
        commit(f);
        return true;
      }
      return false;
    },
    onKey(f, key) {
      if (key === 'Escape') {
        if (st.phase !== 'select') {
          st.phase = 'select';
          st.base = null;
          st.cursor = null;
          f.setPreview([]);
          promptFor(f);
          return true;
        }
        return false;
      }
      if (key === 'Enter') {
        if (st.phase === 'select') {
          if (f.selectionEntities().length === 0) {
            f.status('Seçim boş; komut iptal edildi');
            f.finishTool();
            return true;
          }
          st.phase = 'base';
          promptFor(f);
          return true;
        }
        if (st.phase === 'target') {
          commit(f);
          return true;
        }
        return false;
      }
      return false;
    },
    awaitingInput: () => st.phase !== 'select',
  };
}

// ---------- AYNALA ----------

/** Seçimi iki noktadan geçen eksene göre aynalar; asıl nesneler kalır */
export function createMirrorTool(): Tool {
  let phase: 'select' | 'first' | 'second' = 'select';
  let a: Vec2 | null = null;

  const promptFor = (f: ToolFacade): void => {
    if (phase === 'select') f.setPrompt('AYNALA — Nesneleri seçin, Enter ile onaylayın:');
    else if (phase === 'first') f.setPrompt('AYNALA — Ayna ekseninin ilk noktası:');
    else f.setPrompt('AYNALA — Ayna ekseninin ikinci noktası:');
  };
  const reset = (f: ToolFacade): void => {
    a = null;
    phase = f.selectionEntities().length > 0 ? 'first' : 'select';
    f.setPreview([]);
    promptFor(f);
  };
  const second = (f: ToolFacade, b: Vec2): void => {
    if (!a || dist(a, b) < 1e-9) {
      f.status('Eksen için iki farklı nokta gerekir');
      return;
    }
    const axis: [Vec2, Vec2] = [a, b];
    const clones = assignNewIds(f.doc(), f.selectionEntities().map((e) => mirrorEntity(e, ...axis)));
    if (clones.length > 0) {
      f.execute(addEntitiesCmd(clones, 'Aynala'));
      f.setSelection(clones.map((c) => c.id));
    }
    f.setPreview([]);
    f.finishTool();
  };

  return {
    name: 'mirror',
    onActivate: reset,
    onPointerDown(f, p, e) {
      if (e.button !== 0) return;
      if (phase === 'select') {
        selectionPhaseClick(f, p, e);
      } else if (phase === 'first') {
        a = p;
        phase = 'second';
        promptFor(f);
      } else if (a) {
        second(f, applyOrtho(f, p, a));
      }
    },
    onPointerMove(f, p) {
      if (phase !== 'second' || !a) return;
      const axis: [Vec2, Vec2] = [a, applyOrtho(f, p, a)];
      if (dist(...axis) < 1e-9) return;
      f.setPreview([
        { kind: 'line', a: axis[0], b: axis[1] },
        { kind: 'entities', entities: f.selectionEntities().map((e) => mirrorEntity(e, ...axis)) },
      ]);
    },
    onText(f, text) {
      if (phase === 'select') return false;
      const pt = parsePointInput(text, a);
      if (!pt) return false;
      if (phase === 'first') {
        a = pt.point;
        phase = 'second';
        promptFor(f);
      } else {
        second(f, pt.point);
      }
      return true;
    },
    onKey(f, key) {
      if (key === 'Escape' && phase === 'second') {
        reset(f);
        return true;
      }
      if (key === 'Enter' && phase === 'select') {
        if (f.selectionEntities().length === 0) {
          f.status('Seçim boş; komut iptal edildi');
          f.finishTool();
        } else {
          reset(f);
        }
        return true;
      }
      return false;
    },
    awaitingInput: () => phase !== 'select',
  };
}

// ---------- MOBİLYA ----------

/** Kitaplıktan seçilen parçayı tıklanan noktaya koyar; Esc'e kadar yenileri eklenir */
export function createFurnitureTool(itemId: string, rotation = 0): Tool {
  let angle = rotation;
  let cursor: Vec2 | null = null;
  const name = FURNITURE.find((i) => i.id === itemId)?.name ?? 'Mobilya';
  const promptFor = (f: ToolFacade): void => {
    f.setPrompt(`${name.toLocaleUpperCase('tr')} — Yerini tıklayın (açı için derece yazın, bitirmek için Esc):`);
  };
  // Önizleme belgenin kimlik sayacını ilerletmesin
  const preview = (f: ToolFacade): void => {
    f.setPreview(cursor ? [{ kind: 'entities', entities: createFurniture({ ...f.doc() }, itemId, cursor, angle) }] : []);
  };
  return {
    name: 'furniture',
    onActivate(f) {
      promptFor(f);
      f.setPreview([]);
    },
    onPointerDown(f, p, e) {
      if (e.button !== 0) return;
      const parts = createFurniture(f.doc(), itemId, p, angle);
      f.execute(addEntitiesCmd(parts, name));
      f.setSelection(parts.map((x) => x.id));
      f.setPreview([]);
    },
    onPointerMove(f, p) {
      cursor = p;
      preview(f);
    },
    onText(f, text) {
      const deg = parseNumber(text);
      if (deg == null) return false;
      angle = (deg * Math.PI) / 180;
      preview(f);
      return true;
    },
    awaitingInput: () => true,
  };
}

// ---------- OFSET ----------

export function createOffsetTool(): Tool {
  let distOff: number | null = null;
  let throughMode = false;
  let target: Entity | null = null;
  let cursor: Vec2 | null = null;

  const promptFor = (f: ToolFacade): void => {
    if (distOff == null && !throughMode) f.setPrompt('OFSET — Mesafe (sayı) veya [N]okta modu:');
    else if (!target) f.setPrompt('OFSET — Nesneyi seçin:');
    else if (throughMode) f.setPrompt('OFSET — Ofsetin geçeceği nokta:');
    else f.setPrompt('OFSET — Tarafı gösterin:');
  };

  const preview = (f: ToolFacade): void => {
    if (!target || !cursor || (distOff == null && !throughMode)) {
      f.setPreview([]);
      return;
    }
    const d = throughMode ? null : distOff;
    if (d == null) {
      f.setPreview([]);
      return;
    }
    const off = offsetEntity(target, d, cursor);
    f.setPreview(off ? [{ kind: 'entities', entities: [off] }] : []);
  };

  const commitOffset = (f: ToolFacade, e: Entity, d: number, pick: Vec2) => {
    const off = offsetEntity(e, d, pick);
    if (!off) {
      f.status('Bu nesne ofsetlenemedi (çok küçük veya desteklenmiyor)');
      return;
    }
    off.id = `e${f.doc().nextId++}`;
    off.layerId = f.currentLayerId();
    f.execute(addEntitiesCmd([off], 'Ofset'));
  };

  return {
    name: 'offset',
    onActivate(f) {
      target = null;
      cursor = null;
      throughMode = false;
      promptFor(f);
      f.setPreview([]);
    },
    onPointerMove(f, p) {
      cursor = p;
      if (target) preview(f);
    },
    onPointerDown(f, p) {
      if (distOff == null && !throughMode) {
        // mesafe bekleniyor: tıklama nesne seçimi olarak değerlendirilir
        const hit = pickEntity(f.doc(), p, f.worldTol(10), { excludeLocked: true });
        if (hit) {
          target = hit;
          promptFor(f);
        }
        return;
      }
      if (!target) {
        const hit = pickEntity(f.doc(), p, f.worldTol(10), { excludeLocked: true });
        if (!hit) {
          f.status('Nesne bulunamadı');
          return;
        }
        if (!throughMode && distOff == null) {
          target = hit;
          promptFor(f);
          return;
        }
        target = hit;
        if (throughMode) {
          promptFor(f);
          return;
        }
        promptFor(f);
        return;
      }
      // taraf veya nokta seçimi
      if (throughMode) {
        const d = hitDistance(target, p);
        commitOffset(f, target, Math.max(d, 1e-6), p);
        target = null;
        promptFor(f);
        f.setPreview([]);
        return;
      }
      if (distOff != null) {
        commitOffset(f, target, distOff, p);
        target = null;
        promptFor(f);
        f.setPreview([]);
      }
    },
    onText(f, text) {
      const t = text.trim().toUpperCase();
      // Nesne mesafeden önce tıklanmışsa mesafe hâlâ bekleniyordur
      const canSetMode = !target || (distOff == null && !throughMode);
      if ((t === 'N' || t === 'NOKTA' || t === 'T') && canSetMode) {
        throughMode = true;
        distOff = null;
        promptFor(f);
        return true;
      }
      const num = parseNumber(text);
      if (num != null && num > 0 && canSetMode) {
        distOff = num;
        throughMode = false;
        promptFor(f);
        return true;
      }
      return false;
    },
    onKey(f, key) {
      if (key === 'Escape') {
        if (target) {
          target = null;
          promptFor(f);
          f.setPreview([]);
          return true;
        }
        if (distOff != null || throughMode) {
          distOff = null;
          throughMode = false;
          promptFor(f);
          return true;
        }
        return false;
      }
      return false;
    },
    awaitingInput: () => true,
  };
}

// ---------- KIRP ----------

export function createTrimTool(): Tool {
  return {
    name: 'trim',
    onActivate(f) {
      f.setPrompt('KIRP — Kırpılacak parçayı tıklayın (Esc = çık):');
      f.setPreview([]);
    },
    onPointerDown(f, p) {
      const hit = pickEntity(f.doc(), p, f.worldTol(10), { excludeLocked: true });
      if (!hit) {
        f.status('Nesne bulunamadı');
        return;
      }
      const res = trimEntity(f.doc(), hit, p);
      if (!res) {
        f.status('Kesişim bulunamadı; kırpılmadı');
        return;
      }
      f.execute(
        batchCmd([removeEntitiesCmd(res.removed, 'Kırp'), addEntitiesCmd(res.added, 'Kırp')], 'Kırp'),
      );
      f.setSelection([]);
    },
    awaitingInput: () => true,
  };
}

// ---------- SİL ----------

export function createEraseTool(): Tool {
  return {
    name: 'erase',
    onActivate(f) {
      const sel = f.selectionEntities();
      if (sel.length > 0) {
        f.execute(removeEntitiesCmd(sel, 'Sil'));
        f.setSelection([]);
        f.finishTool();
        return;
      }
      f.setPrompt('SİL — Silinecek nesneyi tıklayın:');
    },
    onPointerDown(f, p) {
      const hit = pickEntity(f.doc(), p, f.worldTol(10), { excludeLocked: true });
      if (hit) {
        const ids = new Set(withGroups(f.doc(), [hit.id]));
        f.execute(removeEntitiesCmd(f.doc().entities.filter((e) => ids.has(e.id)), 'Sil'));
        f.setSelection(f.selection().filter((i) => !ids.has(i)));
      } else {
        f.status('Nesne bulunamadı');
      }
    },
    awaitingInput: () => false,
  };
}

export { createTransformTool };
