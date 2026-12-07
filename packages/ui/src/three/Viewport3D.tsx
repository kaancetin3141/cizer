// 3B görüntü alanı: Three.js sahnesi, kamera, push/pull, seçim, kesit düzlemi
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { store, useApp } from '../store/app';
import {
  buildSolidMesh, entitySegments, entityColor, docBBox, transformEntity,
  replaceEntitiesCmd, setPropsCmd, SolidEntity, Entity, Vec2, v,
} from '@cizer/core';

interface SceneRefs {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  cameraP: THREE.PerspectiveCamera;
  cameraO: THREE.OrthographicCamera;
  controls: OrbitControls;
  contentGroup: THREE.Group;
  meshesById: Map<string, THREE.Mesh>;
  edgeLinesById: Map<string, THREE.LineSegments>;
  dirLight: THREE.DirectionalLight;
  grid: THREE.GridHelper;
  ground: THREE.Mesh;
  hemi: THREE.HemisphereLight;
  clipPlane: THREE.Plane;
  activeCamera(): THREE.Camera;
}

export function Viewport3D(): React.ReactElement {
  useApp();
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const refs = useRef<SceneRefs | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const dragRef = useRef<
    | { type: 'move'; startGround: Vec2; ids: string[]; before: Entity[] }
    | { type: 'pull'; id: string; h0: number; yStart: number; center: THREE.Vector3; currentH?: number }
    | null
  >(null);
  const clickRef = useRef<{ x: number; y: number; t: number; id: string | null } | null>(null);

  // ---------- sahne kurulumu (bir kez) ----------
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap || refs.current) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.localClippingEnabled = true;
    wrap.appendChild(renderer.domElement);
    renderer.domElement.style.touchAction = 'none';
    renderer.domElement.style.display = 'block';

    const scene = new THREE.Scene();
    const cameraP = new THREE.PerspectiveCamera(50, 1, 0.05, 100000);
    const cameraO = new THREE.OrthographicCamera(-10, 10, 10, -10, -100000, 100000);
    cameraP.position.set(14, 12, 14);
    cameraP.lookAt(0, 0, 0);
    cameraO.position.copy(cameraP.position);

    const controls = new OrbitControls(cameraP, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.12;
    controls.addEventListener('start', () => {
      // kullanıcı elle yörüngelediğinde ön ayar artık geçerli değil
      if (store.state.view3d.view !== 'custom') store.set3D({ view: 'custom' });
    });

    const hemi = new THREE.HemisphereLight(0xdfe9f5, 0x3a4046, 1.0);
    scene.add(hemi);
    const dirLight = new THREE.DirectionalLight(0xffffff, 1.6);
    dirLight.position.set(12, 24, 8);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(2048, 2048);
    scene.add(dirLight);

    const grid = new THREE.GridHelper(40, 40, 0x3a4149, 0x252a30);
    grid.position.y = 0;
    scene.add(grid);
    scene.add(dirLight.target);

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(2000, 2000),
      new THREE.ShadowMaterial({ opacity: 0.28 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.001;
    ground.receiveShadow = true;
    scene.add(ground);

    const contentGroup = new THREE.Group();
    scene.add(contentGroup);

    const clipPlane = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 1e9);

    const refsObj: SceneRefs = {
      renderer, scene, cameraP, cameraO, controls, contentGroup,
      meshesById: new Map(),
      edgeLinesById: new Map(),
      dirLight, grid, ground, hemi, clipPlane,
      activeCamera: () => (store.state.view3d.camera === 'ortho' ? cameraO : cameraP),
    };
    refs.current = refsObj;

    // boyutlandırma
    const resize = () => {
      const w = wrap.clientWidth;
      const h = wrap.clientHeight;
      if (w === 0 || h === 0) return;
      renderer.setSize(w, h, false);
      cameraP.aspect = w / h;
      cameraP.updateProjectionMatrix();
      const halfH = ((cameraO.top - cameraO.bottom) / 2) || 6;
      cameraO.left = -halfH * (w / h);
      cameraO.right = halfH * (w / h);
      cameraO.top = halfH;
      cameraO.bottom = -halfH;
      cameraO.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);

    // render döngüsü
    let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      if (store.state.mode !== '3d') return;
      if (wrap.clientWidth === 0) return;
      controls.update();
      // kesit düzlemi kontrolü
      renderer.render(scene, refsObj.activeCamera());
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      controls.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      refs.current = null;
    };
  }, []);

  // ---------- sane yeniden kurulumu (belge değişince) ----------
  useEffect(() => {
    const r = refs.current;
    if (!r) return;
    const st = store.state;

    // eskisini temizle
    for (const child of [...r.contentGroup.children]) {
      r.contentGroup.remove(child);
      child.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        const mat = (m as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((mm) => mm.dispose());
        else mat?.dispose();
      });
    }
    r.meshesById.clear();
    r.edgeLinesById.clear();

    const dark = st.theme === 'dark';
    const posArr: number[] = [];
    const colArr: number[] = [];
    const lineMat = new THREE.LineBasicMaterial({ vertexColors: true });

    for (const e of st.doc.entities) {
      const layer = st.doc.layers.find((l) => l.id === e.layerId);
      if (layer && !layer.visible) continue;
      if (e.type === 'solid') {
        const mesh = buildSolidMeshObject(e);
        r.contentGroup.add(mesh);
        r.meshesById.set(e.id, mesh);
        const edges = new THREE.LineSegments(
          new THREE.EdgesGeometry(mesh.geometry, 25),
          new THREE.LineBasicMaterial({ color: dark ? 0x14171c : 0x2a2f37, transparent: true, opacity: 0.9 }),
        );
        mesh.add(edges);
        r.edgeLinesById.set(e.id, edges);
        continue;
      }
      // 2B plan çizgileri (zeminde)
      const color = new THREE.Color(entityColor(st.doc, e));
      const segs: [Vec2, Vec2][] = [];
      if (e.type === 'circle') {
        const N = 64;
        for (let i = 0; i < N; i++) {
          const a0 = (i / N) * Math.PI * 2;
          const a1 = ((i + 1) / N) * Math.PI * 2;
          segs.push([
            v(e.center.x + Math.cos(a0) * e.radius, e.center.y + Math.sin(a0) * e.radius),
            v(e.center.x + Math.cos(a1) * e.radius, e.center.y + Math.sin(a1) * e.radius),
          ]);
        }
      } else if (e.type === 'arc') {
        const N = 48;
        const sweep = ((e.end - e.start) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
        for (let i = 0; i < N; i++) {
          const a0 = e.start + (sweep * i) / N;
          const a1 = e.start + (sweep * (i + 1)) / N;
          segs.push([
            v(e.center.x + Math.cos(a0) * e.radius, e.center.y + Math.sin(a0) * e.radius),
            v(e.center.x + Math.cos(a1) * e.radius, e.center.y + Math.sin(a1) * e.radius),
          ]);
        }
      } else {
        segs.push(...entitySegments(e));
      }
      for (const [a, b] of segs) {
        posArr.push(a.x, 0.02, -a.y, b.x, 0.02, -b.y);
        colArr.push(color.r, color.g, color.b, color.r, color.g, color.b);
      }
    }
    if (posArr.length > 0) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(colArr, 3));
      r.contentGroup.add(new THREE.LineSegments(g, lineMat));
    }

    // içerik ölçüsüne göre ızgara ve gölge kamerası
    const bb = docBBox(st.doc);
    const solids = st.doc.entities.filter((e): e is SolidEntity => e.type === 'solid');
    let radius = 8;
    let center = new THREE.Vector3(0, 1.5, 0);
    if (bb) {
      const cx = (bb.min.x + bb.max.x) / 2;
      const cy = (bb.min.y + bb.max.y) / 2;
      const half = Math.max(bb.max.x - bb.min.x, bb.max.y - bb.min.y) / 2;
      radius = Math.max(half * 1.4, 4);
      let heightMax = 1;
      for (const s of solids) heightMax = Math.max(heightMax, s.baseZ + s.height);
      center = new THREE.Vector3(cx, heightMax / 2, -cy);
    }
    const gs = Math.ceil(radius * 2);
    r.grid.scale.setScalar(gs / 40); // GridHelper(40, 40)
    r.grid.position.set(center.x, 0, center.z);
    r.dirLight.position.set(center.x + radius, center.y + radius * 2, center.z + radius * 0.6);
    r.dirLight.target.position.copy(center);
    r.dirLight.target.updateMatrixWorld();
    const sc = r.dirLight.shadow.camera as THREE.OrthographicCamera;
    sc.left = -radius * 1.6;
    sc.right = radius * 1.6;
    sc.top = radius * 1.6;
    sc.bottom = -radius * 1.6;
    sc.far = radius * 8;
    sc.updateProjectionMatrix();
    r.controls.target.copy(center);
    r.controls.minDistance = radius * 0.05;
    r.controls.maxDistance = radius * 12;

    // kesit aralığı
    if (bb) {
      store.state.view3d.sectionPos = store.state.view3d.sectionPos || (bb.min.x + bb.max.x) / 2;
    }
  }, [useApp() && store.state.docVersion]);

  // ---------- görünüm ön ayarı (yalnızca görünüm değişince) ----------
  useEffect(() => {
    const r = refs.current;
    if (!r) return;
    const view = store.state.view3d.view;
    if (view === 'custom') return;
    const bb = docBBox(store.state.doc);
    let radius = 8;
    const center = new THREE.Vector3(0, 1.5, 0);
    if (bb) {
      const cx = (bb.min.x + bb.max.x) / 2;
      const cy = (bb.min.y + bb.max.y) / 2;
      const half = Math.max(bb.max.x - bb.min.x, bb.max.y - bb.min.y) / 2;
      radius = Math.max(half * 1.4, 4);
      const solids = store.state.doc.entities.filter((e): e is SolidEntity => e.type === 'solid');
      let heightMax = 1;
      for (const s of solids) heightMax = Math.max(heightMax, s.baseZ + s.height);
      center.set(cx, heightMax / 2, -cy);
    }
    applyViewPreset(r, view, center, radius);
  }, [useApp() && store.state.view3d.view]);

  // ---------- seçim vurgusu ----------
  useEffect(() => {
    const r = refs.current;
    if (!r) return;
    const sel = new Set(store.state.selection);
    const accent = new THREE.Color(store.state.theme === 'dark' ? 0x39c2b7 : 0x0e9487);
    for (const [id, mesh] of r.meshesById) {
      const mat = mesh.material as THREE.MeshStandardMaterial;
      const selected = sel.has(id);
      mat.emissive.set(selected ? accent : 0x000000);
      mat.emissiveIntensity = selected ? 0.45 : 0;
      const edges = r.edgeLinesById.get(id);
      if (edges) {
        (edges.material as THREE.LineBasicMaterial).color.set(selected ? 0xf2a33c : store.state.theme === 'dark' ? 0x14171c : 0x2a2f37);
      }
    }
  }, [useApp() && store.state.docVersion, useApp() && store.state.selection.join(',')]);

  // ---------- render modu / kamera / kesit ----------
  useEffect(() => {
    const r = refs.current;
    if (!r) return;
    const v3 = store.state.view3d;
    const dark = store.state.theme === 'dark';
    r.renderer.setClearColor(dark ? 0x191d23 : 0xf2f4f7);

    for (const mesh of r.meshesById.values()) {
      const mat = mesh.material as THREE.MeshStandardMaterial;
      mat.wireframe = v3.renderMode === 'wireframe';
      mat.needsUpdate = true;
      mat.clippingPlanes = v3.sectionOn ? [r.clipPlane] : null;
      mesh.castShadow = v3.renderMode === 'realistic';
      mesh.receiveShadow = v3.renderMode === 'realistic';
      mat.roughness = v3.renderMode === 'realistic' ? 0.75 : 0.9;
    }
    for (const edges of r.edgeLinesById.values()) {
      (edges.material as THREE.LineBasicMaterial).visible = v3.renderMode !== 'wireframe';
    }
    r.renderer.shadowMap.enabled = v3.renderMode === 'realistic';
    r.renderer.toneMapping = v3.renderMode === 'realistic' ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping;
    r.dirLight.intensity = v3.renderMode === 'realistic' ? 1.8 : v3.renderMode === 'wireframe' ? 0.6 : 1.5;
    r.hemi.intensity = v3.renderMode === 'wireframe' ? 0.9 : 1.05;

    // kamera geçişi: perspektif <-> ortografik
    if (v3.camera === 'ortho') {
      const dist = r.cameraP.position.distanceTo(r.controls.target);
      const halfH = dist * Math.tan((r.cameraP.fov * Math.PI) / 360);
      const aspect = r.renderer.domElement.clientWidth / Math.max(r.renderer.domElement.clientHeight, 1);
      r.cameraO.left = -halfH * aspect;
      r.cameraO.right = halfH * aspect;
      r.cameraO.top = halfH;
      r.cameraO.bottom = -halfH;
      r.cameraO.position.copy(r.cameraP.position);
      r.cameraO.quaternion.copy(r.cameraP.quaternion);
      r.cameraO.updateProjectionMatrix();
      r.controls.object = r.cameraO;
    } else {
      r.cameraP.position.copy(r.cameraO.position);
      r.cameraP.quaternion.copy(r.cameraO.quaternion);
      r.controls.object = r.cameraP;
    }
    r.controls.update();
  }, [useApp() && (store.state.view3d.camera + store.state.view3d.renderMode + store.state.view3d.sectionOn + store.state.theme)]);

  // kesit konumu
  useEffect(() => {
    const r = refs.current;
    if (!r) return;
    r.clipPlane.constant = store.state.view3d.sectionPos;
  }, [useApp() && store.state.view3d.sectionPos]);

  // ---------- etkileşim ----------
  const ndc = (ev: React.PointerEvent): THREE.Vector2 => {
    const rect = (ev.currentTarget as HTMLElement).getBoundingClientRect();
    return new THREE.Vector2(
      ((ev.clientX - rect.left) / rect.width) * 2 - 1,
      -((ev.clientY - rect.top) / rect.height) * 2 + 1,
    );
  };

  const groundPoint = (ev: React.PointerEvent): Vec2 | null => {
    const r = refs.current;
    if (!r) return null;
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc(ev), r.activeCamera());
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const hit = new THREE.Vector3();
    const res = ray.ray.intersectPlane(plane, hit);
    if (!res) return null;
    return v(hit.x, -hit.z);
  };

  const pickSolid = (ev: React.PointerEvent): { id: string; point: THREE.Vector3; faceNormal: THREE.Vector3 } | null => {
    const r = refs.current;
    if (!r) return null;
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc(ev), r.activeCamera());
    const meshes = [...r.meshesById.values()];
    const hits = ray.intersectObjects(meshes, false);
    if (hits.length === 0) return null;
    const hit = hits[0];
    const id = hit.object.userData.entityId as string;
    const n = hit.face ? hit.face.normal.clone() : new THREE.Vector3(0, 1, 0);
    return { id, point: hit.point, faceNormal: n };
  };

  const onPointerDown = (ev: React.PointerEvent) => {
    (ev.currentTarget as HTMLElement).setPointerCapture(ev.pointerId);
    pointers.current.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    const r = refs.current;
    if (!r) return;
    const st = store.state;
    const tool = st.toolName;

    if (tool === 'pushpull') {
      const hit = pickSolid(ev);
      if (hit && hit.faceNormal.y > 0.55) {
        // üst yüzeyi çek
        const solid = st.doc.entities.find((e) => e.id === hit.id) as SolidEntity | undefined;
        if (solid) {
          store.setSelection([hit.id]);
          const camDir = new THREE.Vector3();
          r.activeCamera().getWorldDirection(camDir);
          const planeN = new THREE.Vector3(camDir.x, 0, camDir.z).normalize().negate();
          const plane = new THREE.Plane(planeN, 0);
          plane.setFromNormalAndCoplanarPoint(planeN, hit.point);
          const ray = new THREE.Raycaster();
          ray.setFromCamera(ndc(ev), r.activeCamera());
          const p = new THREE.Vector3();
          if (ray.ray.intersectPlane(plane, p)) {
            dragRef.current = { type: 'pull', id: hit.id, h0: solid.height, yStart: p.y, center: hit.point.clone() };
            r.controls.enabled = false;
            return;
          }
        }
      }
      return;
    }

    if (tool === 'select') {
      const hit = pickSolid(ev);
      if (hit) {
        if (store.state.selection.includes(hit.id)) {
          const g = groundPoint(ev);
          if (g) {
            const before = store.state.selection
              .map((id) => st.doc.entities.find((e) => e.id === id))
              .filter((e): e is Entity => !!e);
            dragRef.current = { type: 'move', startGround: g, ids: [...store.state.selection], before };
            r.controls.enabled = false;
            clickRef.current = { x: ev.clientX, y: ev.clientY, t: Date.now(), id: hit.id };
            return;
          }
        }
        clickRef.current = { x: ev.clientX, y: ev.clientY, t: Date.now(), id: hit.id };
        return;
      }
      clickRef.current = { x: ev.clientX, y: ev.clientY, t: Date.now(), id: null };
      return;
    }

    // çizim araçları: zemin düzleminde nokta (2B ile aynı araçlar)
    const g = groundPoint(ev);
    if (g) {
      store.toolPointerDown(g, {
        shift: ev.shiftKey, ctrl: ev.ctrlKey, alt: ev.altKey, button: 0,
        pointerType: ev.pointerType, pressure: ev.pressure,
      });
      r.controls.enabled = false;
    }
  };

  const onPointerMove = (ev: React.PointerEvent) => {
    const r = refs.current;
    if (!r) return;
    pointers.current.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    const drag = dragRef.current;

    if (drag && drag.type === 'move') {
      const g = groundPoint(ev);
      if (g) {
        const dx = g.x - drag.startGround.x;
        const dy = g.y - drag.startGround.y;
        for (const id of drag.ids) {
          const mesh = r.meshesById.get(id);
          if (mesh) mesh.position.set(dx, 0, -dy);
        }
      }
      return;
    }

    if (drag && drag.type === 'pull') {
      const solid = store.state.doc.entities.find((e) => e.id === drag.id) as SolidEntity | undefined;
      if (!solid) return;
      const camDir = new THREE.Vector3();
      r.activeCamera().getWorldDirection(camDir);
      const planeN = new THREE.Vector3(camDir.x, 0, camDir.z).normalize().negate();
      const plane = new THREE.Plane();
      plane.setFromNormalAndCoplanarPoint(planeN, drag.center);
      const ray = new THREE.Raycaster();
      ray.setFromCamera(ndc(ev), r.activeCamera());
      const p = new THREE.Vector3();
      if (ray.ray.intersectPlane(plane, p)) {
        const newH = Math.max(0.001, drag.h0 + (p.y - drag.yStart));
        updateSolidMeshHeight(r, drag.id, solid, newH);
        drag.currentH = newH;
      }
      return;
    }

    const g = groundPoint(ev);
    if (g && store.state.toolName !== 'select' && store.state.toolName !== 'pushpull') {
      store.toolPointerMove(g, {
        shift: ev.shiftKey, ctrl: ev.ctrlKey, alt: ev.altKey, button: 0,
        pointerType: ev.pointerType, pressure: ev.pressure,
      });
    }
  };

  const onPointerUp = (ev: React.PointerEvent) => {
    pointers.current.delete(ev.pointerId);
    const r = refs.current;
    if (!r) return;
    const drag = dragRef.current;
    dragRef.current = null;
    r.controls.enabled = true;

    if (drag && drag.type === 'move') {
      const g = groundPoint(ev);
      if (g) {
        const dx = g.x - drag.startGround.x;
        const dy = g.y - drag.startGround.y;
        if (Math.abs(dx) > 1e-9 || Math.abs(dy) > 1e-9) {
          const after = drag.before.map((e) => transformEntity(e, { move: v(dx, dy) }));
          store.execute(replaceEntitiesCmd(drag.before, after, 'Taşı (3B)'));
          return;
        }
      }
      // hareket yoksa: sıradan seçim tıklaması
      resetMeshPositions(r, drag.ids);
      return;
    }

    if (drag && drag.type === 'pull') {
      const currentH = drag.currentH;
      const solid = store.state.doc.entities.find((e) => e.id === drag.id) as SolidEntity | undefined;
      if (solid && currentH != null && Math.abs(currentH - solid.height) > 1e-6) {
        store.execute(setPropsCmd(drag.id, { height: currentH }, 'Push/Pull'));
        store.setStatus(`Yükseklik: ${currentH.toFixed(2)}`);
      }
      return;
    }

    // tıklama mı sürükleme mi?
    if (clickRef.current) {
      const moved = Math.hypot(ev.clientX - clickRef.current.x, ev.clientY - clickRef.current.y);
      const dt = Date.now() - clickRef.current.t;
      if (moved < 6 && dt < 450) {
        const id = clickRef.current.id;
        if (id) {
          if (ev.shiftKey) {
            const sel = store.state.selection;
            store.setSelection(sel.includes(id) ? sel.filter((i) => i !== id) : [...sel, id]);
          } else {
            store.setSelection([id]);
          }
        } else if (!ev.shiftKey) {
          store.setSelection([]);
        }
      }
      clickRef.current = null;
      return;
    }

    // çizim araçları: bırakma
    if (store.state.toolName !== 'select' && store.state.toolName !== 'pushpull') {
      const g = groundPoint(ev);
      if (g) {
        store.toolPointerUp(g, {
          shift: ev.shiftKey, ctrl: ev.ctrlKey, alt: ev.altKey, button: 0,
          pointerType: ev.pointerType, pressure: ev.pressure,
        });
      }
    }
  };

  return (
    <div
      ref={wrapRef}
      className="viewport3d"
      style={{ position: 'absolute', inset: 0 }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    />
  );
}

// ---------- yardımcılar ----------

function buildSolidMeshObject(e: SolidEntity): THREE.Mesh {
  const m = buildSolidMesh(e);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(m.positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(m.normals, 3));
  geo.setIndex(m.indices);
  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(e.color ?? '#b7bfca'),
    roughness: 0.85,
    metalness: 0,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.userData.entityId = e.id;
  return mesh;
}

function updateSolidMeshHeight(r: SceneRefs, id: string, solid: SolidEntity, newHeight: number): void {
  const mesh = r.meshesById.get(id);
  if (!mesh) return;
  const m = buildSolidMesh({ ...solid, height: newHeight });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(m.positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(m.normals, 3));
  geo.setIndex(m.indices);
  mesh.geometry.dispose();
  mesh.geometry = geo;
  const edges = r.edgeLinesById.get(id);
  if (edges) {
    edges.geometry.dispose();
    edges.geometry = new THREE.EdgesGeometry(geo, 25);
  }
}

function resetMeshPositions(r: SceneRefs, ids: string[]): void {
  for (const id of ids) {
    const mesh = r.meshesById.get(id);
    if (mesh) mesh.position.set(0, 0, 0);
  }
}

function applyViewPreset(r: SceneRefs, view: string, center: THREE.Vector3, radius: number): void {
  const cam = r.cameraP;
  const R = Math.max(radius * 2.2, 5);
  switch (view) {
    case 'plan':
      cam.position.set(center.x, R, center.z + R * 0.0012);
      break;
    case 'front':
      cam.position.set(center.x, center.y, center.z + R);
      break;
    case 'left':
      cam.position.set(center.x - R, center.y, center.z);
      break;
    case 'right':
      cam.position.set(center.x + R, center.y, center.z);
      break;
    case 'iso':
    default:
      cam.position.set(center.x + R * 0.62, center.y + R * 0.55, center.z + R * 0.62);
      break;
  }
  r.controls.target.copy(center);
  cam.lookAt(center);
  r.controls.update();
  // ortografik kamera da aynı yöne baksın
  r.cameraO.position.copy(cam.position);
  r.cameraO.quaternion.copy(cam.quaternion);
  const dist = cam.position.distanceTo(center);
  const halfH = dist * Math.tan((cam.fov * Math.PI) / 360);
  const aspect = Math.max(r.renderer.domElement.clientWidth / Math.max(r.renderer.domElement.clientHeight, 1), 0.1);
  r.cameraO.left = -halfH * aspect;
  r.cameraO.right = halfH * aspect;
  r.cameraO.top = halfH;
  r.cameraO.bottom = -halfH;
  r.cameraO.updateProjectionMatrix();
}
