// 2B görüntü alanı: canvas, fare/dokunmatik/kalem girişleri, pan/zoom
import { useEffect, useRef } from 'react';
import { store, useApp } from '../store/app';
import { render2D } from './renderer2d';


export let exportCanvas2D: HTMLCanvasElement | null = null;

export function Viewport2D(): React.ReactElement {
  const s = useApp();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const fittedRef = useRef(false);
  const drawRef = useRef<(() => void) | null>(null);

  // çoklu dokunuş durumu
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinchRef = useRef<{ dist: number; cx: number; cy: number } | null>(null);
  const panRef = useRef<{ x: number; y: number } | null>(null);
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const spaceRef = useRef(false);
  const mousePos = useRef<{ x: number; y: number } | null>(null);

  // ---------- boyutlandırma ----------
  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    exportCanvas2D = canvas;
    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      const w = wrap.clientWidth;
      const h = wrap.clientHeight;
      if (w === 0 || h === 0) return;
      const cw = Math.round(w * dpr);
      const ch = Math.round(h * dpr);
      // yalnızca gerçekten değiştiğinde ata: aynı değere atama tuvali temizler
      if (canvas.width !== cw || canvas.height !== ch) {
        canvas.width = cw;
        canvas.height = ch;
      }
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      store.setViewSize(w, h);
      if (!fittedRef.current) {
        fittedRef.current = true;
        store.fitView();
      }
      // boyut değişikliğinden (veya RO ilk tetiklemesinden) sonra yeniden çiz
      drawRef.current?.();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, []);

  // ---------- render döngüsü ----------
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let raf = 0;
    const draw = () => {
      raf = 0;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const dpr = window.devicePixelRatio || 1;
      const w = canvas.width / dpr;
      const h = canvas.height / dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const st = store.state;
      try {
        render2D({
          ctx,
          w,
          h,
          doc: st.doc,
          viewport: st.viewport,
          theme: st.theme,
          settings: { showGrid: st.settings.showGrid, gridSpacing: st.settings.gridSpacing },
          selection: st.selection,
          hover: st.hover,
          preview: store.preview,
          snapMarker: st.snapMarker,
          windowSel: null,
          cursor: st.cursor,
          crosshair: st.toolName !== 'select' && !!st.cursor,
        });
      } catch (err) {
        console.error('render2D hatası', err);
      }
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(draw);
    };
    drawRef.current = schedule;
    schedule();
    const unsub = store.subscribe(schedule);
    return () => {
      unsub();
      drawRef.current = null;
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  // ---------- klavye: boşluk tuşu ile pan ----------
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code === 'Space') spaceRef.current = true;
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Space') spaceRef.current = false;
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  const toWorld = (ev: PointerEvent | MouseEvent): { x: number; y: number } => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
  };

  const info = (ev: PointerEvent) => ({
    shift: ev.shiftKey,
    ctrl: ev.ctrlKey,
    alt: ev.altKey,
    button: ev.button,
    pointerType: ev.pointerType,
    pressure: ev.pressure,
  });

  const clearLongPress = () => {
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  };

  // ---------- işaretçi olayları ----------
  const onPointerDown = (ev: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(ev.pointerId);
    const sp = toWorld(ev.nativeEvent as PointerEvent);
    pointers.current.set(ev.pointerId, sp);
    clearLongPress();

    if (pointers.current.size >= 2) {
      // iki parmak: pinch zoom + pan
      const pts = [...pointers.current.values()].slice(0, 2);
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      pinchRef.current = { dist, cx: (pts[0].x + pts[1].x) / 2, cy: (pts[0].y + pts[1].y) / 2 };
      panRef.current = null;
      return;
    }

    if (ev.pointerType === 'touch') {
      longPressTimer.current = setTimeout(() => {
        if (pointers.current.size === 1 && !panRef.current) {
          if (store.state.toolName !== 'select') {
            store.rightClick();
          } else {
            store.openContextMenu(sp.x, sp.y);
          }
          try {
            navigator.vibrate?.(15);
          } catch { /* yoksay */ }
        }
      }, 550);
    }

    if (ev.button === 1 || spaceRef.current) {
      panRef.current = sp;
      return;
    }
    if (ev.button === 0) {
      const world = store.screenToWorld(sp);
      store.toolPointerDown(world, info(ev.nativeEvent as PointerEvent));
    }
  };

  const onPointerMove = (ev: React.PointerEvent<HTMLCanvasElement>) => {
    const sp = toWorld(ev.nativeEvent as PointerEvent);
    if (pointers.current.has(ev.pointerId)) pointers.current.set(ev.pointerId, sp);
    mousePos.current = sp;

    if (pointers.current.size >= 2 && pinchRef.current) {
      const pts = [...pointers.current.values()].slice(0, 2);
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const cx = (pts[0].x + pts[1].x) / 2;
      const cy = (pts[0].y + pts[1].y) / 2;
      if (pinchRef.current.dist > 0 && dist > 0) {
        store.zoomAt({ x: cx, y: cy }, dist / pinchRef.current.dist);
      }
      store.panBy(cx - pinchRef.current.cx, cy - pinchRef.current.cy);
      pinchRef.current = { dist, cx, cy };
      return;
    }

    if (panRef.current) {
      store.panBy(sp.x - panRef.current.x, sp.y - panRef.current.y);
      panRef.current = sp;
      return;
    }

    // uzun basma hareketle iptal
    if (longPressTimer.current && pointers.current.size === 1) {
      const start = pointers.current.get(ev.pointerId);
      if (start && Math.hypot(sp.x - start.x, sp.y - start.y) > 10) clearLongPress();
    }

    const world = store.screenToWorld(sp);
    store.toolPointerMove(world, info(ev.nativeEvent as PointerEvent));
  };

  const onPointerUp = (ev: React.PointerEvent<HTMLCanvasElement>) => {
    clearLongPress();
    const sp = toWorld(ev.nativeEvent as PointerEvent);
    pointers.current.delete(ev.pointerId);
    if (pointers.current.size < 2) pinchRef.current = null;
    if (panRef.current) {
      panRef.current = null;
      return;
    }
    if (ev.button === 0 && pointers.current.size === 0) {
      const world = store.screenToWorld(sp);
      store.toolPointerUp(world, info(ev.nativeEvent as PointerEvent));
    }
  };

  const onWheel = (ev: React.WheelEvent<HTMLCanvasElement>) => {
    ev.preventDefault();
    const sp = toWorld(ev.nativeEvent as WheelEvent);
    const factor = Math.exp(-ev.deltaY / 220);
    store.zoomAt(sp, factor);
  };

  const onContextMenu = (ev: React.MouseEvent<HTMLCanvasElement>) => {
    ev.preventDefault();
    const sp = toWorld(ev.nativeEvent as MouseEvent);
    if (store.state.toolName !== 'select') {
      store.rightClick();
    } else {
      store.openContextMenu(sp.x, sp.y);
    }
  };

  const onDoubleClick = (ev: React.MouseEvent<HTMLCanvasElement>) => {
    const sp = toWorld(ev.nativeEvent as MouseEvent);
    const world = store.screenToWorld(sp);
    store.toolDoubleClick(world, {
      shift: ev.shiftKey, ctrl: ev.ctrlKey, alt: ev.altKey, button: 0, pointerType: 'mouse', pressure: 0.5,
    });
  };

  const cursorStyle = panRef.current
    ? 'grabbing'
    : s.state.toolName !== 'select'
      ? 'crosshair'
      : 'default';

  return (
    <div
      ref={wrapRef}
      className="viewport2d"
      style={{ position: 'absolute', inset: 0 }}
    >
      <canvas
        ref={canvasRef}
        style={{ cursor: cursorStyle, touchAction: 'none', display: 'block' }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onWheel={onWheel}
        onContextMenu={onContextMenu}
        onDoubleClick={onDoubleClick}
      />
    </div>
  );
}
