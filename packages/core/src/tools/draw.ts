// Çizim araçları: çizgi, çoklu çizgi, dikdörtgen, daire, yay, metin
import { add, dist, norm, orthoProject, sub, v, Vec2 } from '../geometry/vec2';
import { LineEntity, PolylineEntity, CircleEntity, ArcEntity, TextEntity, nextEntityId } from '../document/types';
import { arcFrom3Points } from '../geometry/geom';
import { addEntitiesCmd } from '../commands/index';
import { parseNumber, parsePointInput, PointerInfo, PreviewItem, Tool, ToolFacade } from './base';

function baseProps(f: ToolFacade): { id: string; layerId: string } {
  return { id: `e${f.doc().nextId++}`, layerId: f.currentLayerId() };
}

function applyOrtho(f: ToolFacade, p: Vec2, base: Vec2 | null): Vec2 {
  if (base && f.ortho()) return orthoProject(p, base);
  return p;
}

// ---------- ÇİZGİ ----------

export function createLineTool(): Tool {
  let p1: Vec2 | null = null;
  let cursor: Vec2 | null = null;

  const commit = (f: ToolFacade, a: Vec2, b: Vec2) => {
    const e: LineEntity = { ...baseProps(f), type: 'line', start: a, end: b };
    f.execute(addEntitiesCmd([e], 'Çizgi'));
  };

  const preview = (f: ToolFacade): void => {
    const items: PreviewItem[] = [];
    if (p1 && cursor) items.push({ kind: 'line', a: p1, b: cursor });
    f.setPreview(items);
  };

  return {
    name: 'line',
    onActivate(f) {
      p1 = null;
      cursor = null;
      f.setPrompt('ÇİZGİ — İlk nokta:');
      preview(f);
    },
    onPointerMove(f, p) {
      cursor = p;
      if (p1) cursor = applyOrtho(f, p, p1);
      preview(f);
    },
    onPointerDown(f, p) {
      const q = p1 ? applyOrtho(f, p, p1) : p;
      if (!p1) {
        p1 = q;
        f.setPrompt('ÇİZGİ — Sonraki nokta (uzunluk girebilirsiniz):');
      } else {
        commit(f, p1, q);
        p1 = q;
      }
    },
    onText(f, text) {
      const num = parseNumber(text);
      if (p1 && num != null && num > 0) {
        // imleç yönünde verilen uzunlukta nokta
        const dir = cursor && dist(cursor, p1) > 1e-9 ? norm(sub(cursor, p1)) : v(1, 0);
        const q = applyOrtho(f, add(p1, { x: dir.x * num, y: dir.y * num }), p1);
        commit(f, p1, q);
        p1 = q;
        return true;
      }
      const pt = parsePointInput(text, p1);
      if (pt) {
        const q = p1 ? applyOrtho(f, pt.point, p1) : pt.point;
        if (!p1) {
          p1 = q;
          f.setPrompt('ÇİZGİ — Sonraki nokta (uzunluk girebilirsiniz):');
        } else {
          commit(f, p1, q);
          p1 = q;
        }
        return true;
      }
      return false;
    },
    onKey(f, key) {
      if (key === 'Escape') {
        if (p1) {
          p1 = null;
          f.setPrompt('ÇİZGİ — İlk nokta:');
          f.setPreview([]);
          return true;
        }
        return false;
      }
      if (key === 'Enter') {
        f.setPreview([]);
        f.finishTool();
        return true;
      }
      return false;
    },
    awaitingInput: () => true,
  };
}

// ---------- ÇOKLU ÇİZGİ ----------

export function createPolylineTool(): Tool {
  let points: Vec2[] = [];
  let cursor: Vec2 | null = null;

  const preview = (f: ToolFacade): void => {
    const items: PreviewItem[] = [];
    if (points.length > 0) {
      items.push({ kind: 'polyline', points: cursor ? [...points, cursor] : [...points], closed: false });
      if (points.length >= 3) {
        const near = cursor && dist(cursor, points[0]) <= f.worldTol(14);
        if (near) items.push({ kind: 'point', p: points[0] });
      }
    }
    f.setPreview(items);
  };

  const commit = (f: ToolFacade, closed: boolean) => {
    if (points.length < 2) return;
    const e: PolylineEntity = { ...baseProps(f), type: 'polyline', points: points.map((p) => ({ ...p })), closed };
    f.execute(addEntitiesCmd([e], 'Çoklu Çizgi'));
  };

  return {
    name: 'polyline',
    onActivate(f) {
      points = [];
      cursor = null;
      f.setPrompt('ÇOKLU ÇİZGİ — Başlangıç noktası:');
      f.setPreview([]);
    },
    onPointerMove(f, p) {
      const base = points.length ? points[points.length - 1] : null;
      cursor = applyOrtho(f, p, base);
      preview(f);
    },
    onPointerDown(f, p) {
      // kapanma yakalaması
      if (points.length >= 3 && dist(p, points[0]) <= f.worldTol(14)) {
        commit(f, true);
        points = [];
        f.setPrompt('ÇOKLU ÇİZGİ — Başlangıç noktası:');
        f.setPreview([]);
        return;
      }
      points.push(p);
      f.setPrompt('ÇOKLU ÇİZGİ — Sonraki nokta (Kapat = K, Enter = bitir):');
      preview(f);
    },
    onText(f, text) {
      const t = text.trim().toUpperCase();
      if ((t === 'K' || t === 'KAPAT' || t === 'C') && points.length >= 3) {
        commit(f, true);
        points = [];
        f.setPrompt('ÇOKLU ÇİZGİ — Başlangıç noktası:');
        f.setPreview([]);
        return true;
      }
      const num = parseNumber(text);
      const last = points.length ? points[points.length - 1] : null;
      if (num != null && num > 0 && last && cursor) {
        const dir = dist(cursor, last) > 1e-9 ? norm(sub(cursor, last)) : v(1, 0);
        points.push(applyOrtho(f, add(last, { x: dir.x * num, y: dir.y * num }), last));
        preview(f);
        return true;
      }
      const pt = parsePointInput(text, last);
      if (pt && last) {
        points.push(applyOrtho(f, pt.point, last));
        preview(f);
        return true;
      }
      if (pt && !last) {
        points.push(pt.point);
        f.setPrompt('ÇOKLU ÇİZGİ — Sonraki nokta:');
        preview(f);
        return true;
      }
      return false;
    },
    onKey(f, key) {
      if (key === 'Escape') {
        points = [];
        f.setPreview([]);
        return false; // aracı da kapat
      }
      if (key === 'Enter') {
        commit(f, false);
        points = [];
        f.setPreview([]);
        f.finishTool();
        return true;
      }
      return false;
    },
    awaitingInput: () => true,
  };
}

// ---------- DİKDÖRTGEN ----------

export function createRectTool(): Tool {
  let p1: Vec2 | null = null;
  let cursor: Vec2 | null = null;

  const preview = (f: ToolFacade): void => {
    if (p1 && cursor) f.setPreview([{ kind: 'rect', a: p1, b: cursor }]);
    else f.setPreview([]);
  };

  const commit = (f: ToolFacade, a: Vec2, b: Vec2) => {
    const pts: Vec2[] = [a, v(b.x, a.y), b, v(a.x, b.y)];
    const e: PolylineEntity = { ...baseProps(f), type: 'polyline', points: pts, closed: true };
    f.execute(addEntitiesCmd([e], 'Dikdörtgen'));
  };

  return {
    name: 'rect',
    onActivate(f) {
      p1 = null;
      cursor = null;
      f.setPrompt('DİKDÖRTGEN — İlk köşe:');
      f.setPreview([]);
    },
    onPointerMove(f, p) {
      cursor = p1 ? applyOrtho(f, p, p1) : p;
      preview(f);
    },
    onPointerDown(f, p) {
      if (!p1) {
        p1 = p;
        f.setPrompt('DİKDÖRTGEN — Karşı köşe (genişlik,yükseklik girebilirsiniz):');
      } else {
        commit(f, p1, p);
        p1 = null;
        f.setPrompt('DİKDÖRTGEN — İlk köşe:');
        f.setPreview([]);
      }
    },
    onText(f, text) {
      const pt = parsePointInput(text, p1);
      if (pt) {
        if (!p1) {
          p1 = pt.point;
          f.setPrompt('DİKDÖRTGEN — Karşı köşe:');
        } else {
          commit(f, p1, pt.point);
          p1 = null;
          f.setPrompt('DİKDÖRTGEN — İlk köşe:');
          f.setPreview([]);
        }
        return true;
      }
      return false;
    },
    onKey(f, key) {
      if (key === 'Escape') {
        if (p1) {
          p1 = null;
          f.setPrompt('DİKDÖRTGEN — İlk köşe:');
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

// ---------- DAİRE ----------

export function createCircleTool(): Tool {
  let center: Vec2 | null = null;
  let cursor: Vec2 | null = null;

  const preview = (f: ToolFacade): void => {
    if (center && cursor) f.setPreview([{ kind: 'circle', center, radius: dist(center, cursor) }]);
    else f.setPreview([]);
  };

  const commit = (f: ToolFacade, c: Vec2, r: number) => {
    if (r < 1e-9) return;
    const e: CircleEntity = { ...baseProps(f), type: 'circle', center: c, radius: r };
    f.execute(addEntitiesCmd([e], 'Daire'));
  };

  return {
    name: 'circle',
    onActivate(f) {
      center = null;
      cursor = null;
      f.setPrompt('DAİRE — Merkez noktası:');
      f.setPreview([]);
    },
    onPointerMove(f, p) {
      cursor = p;
      preview(f);
    },
    onPointerDown(f, p) {
      if (!center) {
        center = p;
        f.setPrompt('DAİRE — Yarıçap (sürükleyin veya sayı girin):');
      } else {
        commit(f, center, dist(center, p));
        center = null;
        f.setPrompt('DAİRE — Merkez noktası:');
        f.setPreview([]);
      }
    },
    onText(f, text) {
      const num = parseNumber(text);
      if (num != null && num > 0 && center) {
        commit(f, center, num);
        center = null;
        f.setPrompt('DAİRE — Merkez noktası:');
        f.setPreview([]);
        return true;
      }
      const pt = parsePointInput(text, center);
      if (pt) {
        if (!center) {
          center = pt.point;
          f.setPrompt('DAİRE — Yarıçap (sürükleyin veya sayı girin):');
        } else {
          commit(f, center, dist(center, pt.point));
          center = null;
          f.setPrompt('DAİRE — Merkez noktası:');
          f.setPreview([]);
        }
        return true;
      }
      return false;
    },
    onKey(f, key) {
      if (key === 'Escape') {
        if (center) {
          center = null;
          f.setPrompt('DAİRE — Merkez noktası:');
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

// ---------- YAY ----------

export function createArcTool(): Tool {
  let p1: Vec2 | null = null;
  let p2: Vec2 | null = null;
  let cursor: Vec2 | null = null;

  const preview = (f: ToolFacade): void => {
    const items: PreviewItem[] = [];
    if (p1 && !p2 && cursor) items.push({ kind: 'line', a: p1, b: cursor });
    if (p1 && p2 && cursor) {
      const arc = arcFrom3Points(p1, p2, cursor);
      if (arc) items.push({ kind: 'arc', center: arc.center, radius: arc.radius, start: arc.start, end: arc.end });
    }
    if (p1) items.push({ kind: 'point', p: p1 });
    if (p2) items.push({ kind: 'point', p: p2 });
    f.setPreview(items);
  };

  const commit = (f: ToolFacade, a: Vec2, mid: Vec2, b: Vec2) => {
    const arc = arcFrom3Points(a, mid, b);
    if (!arc) {
      f.status('Noktalar doğrusal; yay oluşturulamadı');
      return;
    }
    const e: ArcEntity = { ...baseProps(f), type: 'arc', center: arc.center, radius: arc.radius, start: arc.start, end: arc.end };
    f.execute(addEntitiesCmd([e], 'Yay'));
  };

  return {
    name: 'arc',
    onActivate(f) {
      p1 = null;
      p2 = null;
      cursor = null;
      f.setPrompt('YAY — Başlangıç noktası:');
      f.setPreview([]);
    },
    onPointerMove(f, p) {
      cursor = p;
      preview(f);
    },
    onPointerDown(f, p) {
      if (!p1) {
        p1 = p;
        f.setPrompt('YAY — Yay üzerinde ikinci nokta:');
      } else if (!p2) {
        p2 = p;
        f.setPrompt('YAY — Bitiş noktası:');
      } else {
        commit(f, p1, p2, p);
        p1 = null;
        p2 = null;
        f.setPrompt('YAY — Başlangıç noktası:');
        f.setPreview([]);
      }
    },
    onText(f, text) {
      const pt = parsePointInput(text, p1);
      if (pt) {
        if (!p1) {
          p1 = pt.point;
          f.setPrompt('YAY — Yay üzerinde ikinci nokta:');
        } else if (!p2) {
          p2 = pt.point;
          f.setPrompt('YAY — Bitiş noktası:');
        } else {
          commit(f, p1, p2, pt.point);
          p1 = null;
          p2 = null;
          f.setPrompt('YAY — Başlangıç noktası:');
          f.setPreview([]);
        }
        return true;
      }
      return false;
    },
    onKey(f, key) {
      if (key === 'Escape') {
        if (p2) {
          p2 = null;
          f.setPrompt('YAY — Yay üzerinde ikinci nokta:');
          f.setPreview([]);
          return true;
        }
        if (p1) {
          p1 = null;
          f.setPrompt('YAY — Başlangıç noktası:');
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

// ---------- METİN ----------

export function createTextTool(): Tool {
  let position: Vec2 | null = null;

  return {
    name: 'text',
    onActivate(f) {
      position = null;
      f.setPrompt('METİN — Konum noktası:');
      f.setPreview([]);
    },
    onPointerDown(f, p) {
      position = p;
      f.setPrompt('METİN — Metni yazıp Enter tuşuna basın:');
      f.setPreview([{ kind: 'point', p }]);
    },
    onPointerMove(f, p) {
      if (!position) f.setPreview([{ kind: 'point', p }]);
    },
    onText(f, text) {
      if (!position) {
        const pt = parsePointInput(text, null);
        if (pt) {
          position = pt.point;
          f.setPrompt('METİN — Metni yazıp Enter tuşuna basın:');
          return true;
        }
        return false;
      }
      const value = text.trim();
      if (value) {
        const e: TextEntity = {
          ...baseProps(f),
          type: 'text',
          position,
          rotation: 0,
          height: f.textHeight(),
          value,
        };
        f.execute(addEntitiesCmd([e], 'Metin'));
      }
      position = null;
      f.setPrompt('METİN — Konum noktası:');
      f.setPreview([]);
      return true;
    },
    onKey(f, key) {
      if (key === 'Escape') {
        if (position) {
          position = null;
          f.setPrompt('METİN — Konum noktası:');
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

export { applyOrtho };
