// Ölçülendirme araçları: doğrusal ve açısal
import { add, angleCCW, angleOf, dist, sub, v, Vec2 } from '../geometry/vec2';
import { DimAngularEntity, DimLinearEntity, nextEntityId } from '../document/types';
import { addEntitiesCmd } from '../commands/index';
import { parseNumber, parsePointInput, Tool, ToolFacade } from './base';
import { applyOrtho } from './draw';

/** Doğrusal ölçü: a noktası -> b noktası -> ölçü çizgisi konumu (taraf + mesafe) */
export function createDimLinearTool(): Tool {
  let a: Vec2 | null = null;
  let b: Vec2 | null = null;
  let cursor: Vec2 | null = null;

  const currentOffset = (): number => {
    if (!a || !b || !cursor) return 0;
    const dir = sub(b, a);
    const l = Math.hypot(dir.x, dir.y);
    if (l < 1e-9) return 0;
    const n = v(-dir.y / l, dir.x / l);
    return (cursor.x - a.x) * n.x + (cursor.y - a.y) * n.y;
  };

  const preview = (f: ToolFacade): void => {
    if (a && b) {
      f.setPreview([{ kind: 'dimLinear', a, b, offset: currentOffset() }]);
    } else if (a && cursor) {
      f.setPreview([{ kind: 'line', a, b: cursor }]);
    } else {
      f.setPreview([]);
    }
  };

  const commit = (f: ToolFacade) => {
    if (!a || !b) return;
    const e: DimLinearEntity = {
      id: `e${f.doc().nextId++}`,
      layerId: f.currentLayerId(),
      type: 'dimLinear',
      a,
      b,
      offset: currentOffset(),
    };
    f.execute(addEntitiesCmd([e], 'Doğrusal Ölçü'));
  };

  return {
    name: 'dimLinear',
    onActivate(f) {
      a = null;
      b = null;
      cursor = null;
      f.setPrompt('DOĞRUSAL ÖLÇÜ — İlk nokta:');
      f.setPreview([]);
    },
    onPointerMove(f, p) {
      cursor = p;
      if (a && !b) cursor = applyOrtho(f, p, a);
      preview(f);
    },
    onPointerDown(f, p) {
      if (!a) {
        a = p;
        f.setPrompt('DOĞRUSAL ÖLÇÜ — İkinci nokta:');
      } else if (!b) {
        b = applyOrtho(f, p, a);
        f.setPrompt('DOĞRUSAL ÖLÇÜ — Ölçü çizgisi konumu (sayı = mesafe):');
      } else {
        commit(f);
        a = null;
        b = null;
        f.setPrompt('DOĞRUSAL ÖLÇÜ — İlk nokta:');
        f.setPreview([]);
      }
    },
    onText(f, text) {
      const pt = parsePointInput(text, b ?? a);
      if (pt) {
        if (!a) {
          a = pt.point;
          f.setPrompt('DOĞRUSAL ÖLÇÜ — İkinci nokta:');
        } else if (!b) {
          b = applyOrtho(f, pt.point, a);
          f.setPrompt('DOĞRUSAL ÖLÇÜ — Ölçü çizgisi konumu (sayı = mesafe):');
        } else {
          cursor = pt.point;
          commit(f);
          a = null;
          b = null;
          f.setPrompt('DOĞRUSAL ÖLÇÜ — İlk nokta:');
          f.setPreview([]);
        }
        return true;
      }
      const num = parseNumber(text);
      if (num != null && a && b && cursor) {
        // imleç tarafında verilen mesafede ölçü
        const cur = currentOffset();
        const side = cur >= 0 ? 1 : -1;
        const dir = sub(b, a);
        const l = Math.hypot(dir.x, dir.y);
        if (l < 1e-9) return false;
        const n = v(-dir.y / l, dir.x / l);
        cursor = v(a.x + n.x * num * side, a.y + n.y * num * side);
        commit(f);
        a = null;
        b = null;
        f.setPrompt('DOĞRUSAL ÖLÇÜ — İlk nokta:');
        f.setPreview([]);
        return true;
      }
      return false;
    },
    onKey(f, key) {
      if (key === 'Escape') {
        if (b) {
          b = null;
          f.setPrompt('DOĞRUSAL ÖLÇÜ — İkinci nokta:');
          f.setPreview([]);
          return true;
        }
        if (a) {
          a = null;
          f.setPrompt('DOĞRUSAL ÖLÇÜ — İlk nokta:');
          f.setPreview([]);
          return true;
        }
        return false;
      }
      return false;
    },
    awaitingInput: () => true,
  };
}

/** Açısal ölçü: köşe -> ışın 1 -> ışın 2 -> yay konumu */
export function createDimAngularTool(): Tool {
  let vertex: Vec2 | null = null;
  let a: Vec2 | null = null;
  let b: Vec2 | null = null;
  let cursor: Vec2 | null = null;

  const currentRadius = (): number => (vertex && cursor ? Math.max(dist(vertex, cursor), 1e-6) : 1);

  const preview = (f: ToolFacade): void => {
    if (vertex && a && b) {
      f.setPreview([{ kind: 'dimAngular', vertex, a, b, radius: currentRadius() }]);
    } else if (vertex && a && cursor) {
      f.setPreview([{ kind: 'line', a: vertex, b: cursor }]);
    } else {
      f.setPreview([]);
    }
  };

  const commit = (f: ToolFacade) => {
    if (!vertex || !a || !b) return;
    const e: DimAngularEntity = {
      id: `e${f.doc().nextId++}`,
      layerId: f.currentLayerId(),
      type: 'dimAngular',
      vertex,
      a,
      b,
      radius: currentRadius(),
    };
    f.execute(addEntitiesCmd([e], 'Açısal Ölçü'));
  };

  return {
    name: 'dimAngular',
    onActivate(f) {
      vertex = null;
      a = null;
      b = null;
      cursor = null;
      f.setPrompt('AÇISAL ÖLÇÜ — Köşe noktası:');
      f.setPreview([]);
    },
    onPointerMove(f, p) {
      cursor = p;
      preview(f);
    },
    onPointerDown(f, p) {
      if (!vertex) {
        vertex = p;
        f.setPrompt('AÇISAL ÖLÇÜ — İlk ışın üzerinde nokta:');
      } else if (!a) {
        a = p;
        f.setPrompt('AÇISAL ÖLÇÜ — İkinci ışın üzerinde nokta:');
      } else if (!b) {
        b = p;
        f.setPrompt('AÇISAL ÖLÇÜ — Ölçü yayının konumu (sayı = yarıçap):');
      } else {
        commit(f);
        vertex = null;
        a = null;
        b = null;
        f.setPrompt('AÇISAL ÖLÇÜ — Köşe noktası:');
        f.setPreview([]);
      }
    },
    onText(f, text) {
      const pt = parsePointInput(text, vertex);
      if (pt) {
        if (!vertex) {
          vertex = pt.point;
          f.setPrompt('AÇISAL ÖLÇÜ — İlk ışın üzerinde nokta:');
        } else if (!a) {
          a = pt.point;
          f.setPrompt('AÇISAL ÖLÇÜ — İkinci ışın üzerinde nokta:');
        } else if (!b) {
          b = pt.point;
          f.setPrompt('AÇISAL ÖLÇÜ — Ölçü yayının konumu (sayı = yarıçap):');
        } else {
          cursor = pt.point;
          commit(f);
          vertex = null;
          a = null;
          b = null;
          f.setPrompt('AÇISAL ÖLÇÜ — Köşe noktası:');
          f.setPreview([]);
        }
        return true;
      }
      const num = parseNumber(text);
      if (num != null && vertex && a && b) {
        cursor = add(vertex, v(num, 0));
        commit(f);
        vertex = null;
        a = null;
        b = null;
        f.setPrompt('AÇISAL ÖLÇÜ — Köşe noktası:');
        f.setPreview([]);
        return true;
      }
      return false;
    },
    onKey(f, key) {
      if (key === 'Escape') {
        if (b) b = null;
        else if (a) a = null;
        else if (vertex) vertex = null;
        else return false;
        f.setPreview([]);
        return true;
      }
      return false;
    },
    awaitingInput: () => true,
  };
}

/** Açı hesabı (gösterim için): CCW köşe-a -> köşe-b */
export function angleBetweenRays(vertex: Vec2, a: Vec2, b: Vec2): number {
  const a1 = angleOf(sub(a, vertex));
  const a2 = angleOf(sub(b, vertex));
  const ccw = angleCCW(a1, a2);
  const cw = angleCCW(a2, a1);
  return Math.min(ccw, cw);
}
