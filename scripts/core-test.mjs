// Çekirdek paket birim testi: dışa aktarımlar, ofset, kırpma, DXF içe aktarma
import {
  newDocument, addEntitiesCmd, v,
  exportSVG, exportPDF, exportDXF, exportOBJ, exportGLTF, serializeDocument, parseDocument,
  importDXF, offsetEntity, trimEntity, hitDistance, computeSnap,
  buildSolidMesh, createWallsFromSelection, History, createSampleDoc,
  addLayerCmd, removeLayerCmd, removeEntitiesCmd, createOffsetTool,
  mirrorEntity, withGroups, assignNewIds, createTransformTool, createMirrorTool, createFurniture, createFurnitureTool,
  takeoff, takeoffTotal, takeoffCSV,
  FURNITURE, TEMPLATES, ProjectStore, entityBBox, pickEntity,
} from '../node_modules/.cache/core-test.mjs';

let pass = 0;
let fail = 0;
const ok = (name, cond) => {
  if (cond) pass++;
  else {
    fail++;
    console.log('HATA:', name);
  }
};

// --- belge kur ---
const doc = newDocument();
const history = new History();
const line = { type: 'line', id: 'e1', layerId: 'L0', start: v(0, 0), end: v(10, 0) };
const rect = { type: 'polyline', id: 'e2', layerId: 'L0', points: [v(0, 0), v(10, 0), v(10, 6), v(0, 6)], closed: true };
const circle = { type: 'circle', id: 'e3', layerId: 'L0', center: v(5, 3), radius: 2 };
const text = { type: 'text', id: 'e4', layerId: 'L0', position: v(2, 8), rotation: 0, height: 0.5, value: 'İstanbul Türkçe ğüşıöç' };
const dim = { type: 'dimLinear', id: 'e5', layerId: 'L0', a: v(0, 0), b: v(10, 0), offset: 1.5 };
doc.entities.push(line, rect, circle, text, dim);

// --- dışa aktarımlar ---
const svg = exportSVG(doc);
ok('SVG üretildi', svg.startsWith('<svg') && svg.includes('İstanbul') && svg.includes('<circle'));
ok('SVG yay/yay içerik kontrol', svg.includes('<text'));

const pdf = exportPDF(doc);
ok('PDF üretildi', String(pdf).startsWith('%PDF-1.4') && String(pdf).includes('%%EOF'));
ok('PDF transliterasyon', !String(pdf).match(/[ğüşöçıİĞÜŞÖÇ]/));

const dxf = exportDXF(doc);
ok('DXF üretildi', dxf.includes('ENTITIES') && dxf.includes('CIRCLE') && dxf.includes('\\U+'));

const walls = createWallsFromSelection(doc, ['e2'], { height: 3, thickness: 0.25, baseZ: 0, color: '#b7bfca' });
ok('Duvar katıları', walls.length === 1 && walls[0].path.length === 4);
const wallDoc = { ...doc, entities: [...doc.entities, ...walls] };
const obj = exportOBJ(wallDoc);
ok('OBJ üretildi', obj.startsWith('#') && obj.includes('v ') && obj.includes('f '));
const gltf = exportGLTF(wallDoc);
const gj = JSON.parse(gltf);
ok('glTF geçerli JSON', gj.asset.version === '2.0' && gj.meshes.length === 1 && gj.buffers[0].uri.startsWith('data:'));

// mesh geometri
const mesh = buildSolidMesh(walls[0]);
ok('Duvar mesh köşeleri', mesh.positions.length / 3 > 40 && mesh.indices.length > 100);

// --- JSON gidiş dönüş ---
const ser = serializeDocument(doc);
const parsed = parseDocument(ser);
ok('JSON gidiş dönüş', parsed.doc.entities.length === 5 && parsed.doc.nextId > 5);

// --- ofset ---
const offLine = offsetEntity(line, 2, v(5, 5));
ok('Çizgi ofset yukarı', offLine && Math.abs(offLine.start.y - 2) < 1e-9 && Math.abs(offLine.end.y - 2) < 1e-9);
const offLine2 = offsetEntity(line, 2, v(5, -5));
ok('Çizgi ofset aşağı', offLine2 && Math.abs(offLine2.start.y + 2) < 1e-9);
const offCircle = offsetEntity(circle, 1, v(8, 3));
ok('Daire ofset dışarı', offCircle && Math.abs(offCircle.radius - 3) < 1e-9);
const offRect = offsetEntity(rect, 1, v(5, 3));
ok('Kapalı polyline ofset (içe)', offRect && offRect.points.length === 4 && Math.abs(offRect.points[1].y - 1) < 0.2);
const offRectOut = offsetEntity(rect, 1, v(5, -3));
ok('Kapalı polyline ofset (dışa)', offRectOut && Math.abs(offRectOut.points[1].y + 1) < 0.2);

// --- kırpma ---
const cutA = { type: 'line', id: 'c1', layerId: 'L0', start: v(5, -5), end: v(5, 5) };
const cutB = { type: 'line', id: 'c2', layerId: 'L0', start: v(2, -5), end: v(2, 5) };
doc.entities.push(cutA, cutB);
const tr = trimEntity(doc, line, v(3, 0.01));
ok('Çizgi ortası kırpma -> iki parça', tr && tr.removed.length === 1 && tr.added.length === 2);
const trEnd = trimEntity(doc, { ...line }, v(8.7, 0));
ok('Çizgi uç kırpma', trEnd && trEnd.added.length >= 1);

// daire kırpma: iki kesici
const trimDoc = { ...newDocument(), entities: [circle, cutA, cutB] };
const ctr = trimEntity(trimDoc, circle, v(5.5, 3.6));
ok('Daire kırpma -> yay', ctr && ctr.added.length === 1 && ctr.added[0].type === 'arc');

// --- snap ---
const snapRes = computeSnap(doc, { raw: v(10.05, 0.05), tol: 0.5, settings: { endpoint: true, midpoint: true, center: true, intersection: true, grid: false }, gridSpacing: 1 });
ok('Uç nokta snap', snapRes && Math.abs(snapRes.point.x - 10) < 1e-9 && snapRes.kind === 'endpoint');

// --- DXF içe aktarma ---
const dxfIn = `0
SECTION
2
ENTITIES
0
LINE
8
0
10
0
20
0
11
10
21
0
0
CIRCLE
8
Duvarlar
10
5
20
5
40
2.5
0
LWPOLYLINE
8
0
90
3
70
1
10
0
20
0
10
4
20
0
10
4
20
3
0
TEXT
8
0
10
1
20
2
40
0.5
1
Merhaba DXF
0
ENDSEC
0
EOF
`;
const imp = importDXF(dxfIn);
ok('DXF içe aktarma', imp.doc.entities.length === 4);
ok('DXF katmanı eklendi', imp.doc.layers.some((l) => l.name === 'Duvarlar'));
const impLine = imp.doc.entities.find((e) => e.type === 'line');
ok('DXF çizgi koordinatı', impLine && impLine.end.x === 10);
const impPoly = imp.doc.entities.find((e) => e.type === 'polyline');
ok('DXF polyline kapalı', impPoly && impPoly.closed === true && impPoly.points.length === 3);

// --- hit test ---
ok('Hit mesafe çizgi', hitDistance(line, v(5, 0.1)) < 0.2);
ok('Hit mesafe daire', Math.abs(hitDistance(circle, v(7, 3)) - 0) < 0.2);

// --- örnek plan ---
const sample = createSampleDoc();
const solids = sample.entities.filter((e) => e.type === 'solid');
ok('Örnek plan katıları', solids.length === 9);
ok('Örnek duvar/döşeme/çatı', ['wall', 'slab', 'roof', 'box', 'cylinder'].every((k) => solids.some((s) => s.kind === k)));
ok('Örnek katmanlar', ['Duvar', 'Döşeme', 'Çatı', 'Mobilya', 'Metin', 'Ölçü'].every((n) => sample.layers.some((l) => l.name === n)));
ok('Örnek metin/ölçü', sample.entities.some((e) => e.type === 'text' && e.value.includes('SALON')) && sample.entities.filter((e) => e.type === 'dimLinear').length === 4);
const sampleMesh = buildSolidMesh(solids.find((s) => s.kind === 'wall'));
ok('Örnek duvar mesh\u2019i', sampleMesh.positions.length / 3 > 40);

// --- geçmiş ---
const hDoc = newDocument();
const hist = new History();
hist.execute(hDoc, addEntitiesCmd([{ ...line, id: 'x1' }]));
hist.execute(hDoc, addEntitiesCmd([{ ...line, id: 'x2' }]));
ok('Geçmiş ekleme', hDoc.entities.length === 2);
hist.undo(hDoc);
ok('Geri al', hDoc.entities.length === 1);
hist.redo(hDoc);
ok('Yinele', hDoc.entities.length === 2);

// --- katman geri al / yinele ---
const lDoc = newDocument();
const lHist = new History();
lHist.execute(lDoc, addLayerCmd(1));
const layerId = lDoc.layers.at(-1).id;
lHist.execute(lDoc, addEntitiesCmd([{ ...line, id: 'k1', layerId }]));
lDoc.currentLayerId = layerId;
lHist.undo(lDoc);
lHist.undo(lDoc);
ok('Katman geri alınca etkin katman geçerli', lDoc.layers.some((l) => l.id === lDoc.currentLayerId));
lHist.redo(lDoc);
lHist.redo(lDoc);
ok('Yinelemede katman kimliği korunur', lDoc.layers.some((l) => l.id === lDoc.entities[0].layerId));

// --- silmeyi geri alınca sıra korunur ---
lDoc.layers.push({ ...lDoc.layers[0], id: 'Lson' });
lHist.execute(lDoc, addEntitiesCmd([{ ...line, id: 'k2', layerId: 'Lson' }]));
const order = () => [...lDoc.layers, ...lDoc.entities].map((x) => x.id).join();
const orderBefore = order();
lHist.execute(lDoc, removeLayerCmd(layerId));
ok('Katman silinince nesneleri de gider', lDoc.entities.length === 1);
lHist.undo(lDoc);
ok('Katman silmeyi geri alma sırası', order() === orderBefore);
lHist.execute(lDoc, removeEntitiesCmd([lDoc.entities[0]]));
lHist.undo(lDoc);
ok('Nesne silmeyi geri alma sırası', order() === orderBefore);

// --- ofset: önce nesne, sonra mesafe ---
const oDoc = newDocument();
oDoc.entities.push({ ...line, id: 'o1' });
const facade = {
  doc: () => oDoc, worldTol: () => 0.2, currentLayerId: () => 'L0',
  setPrompt() {}, setPreview() {}, status() {}, execute: (c) => c.exec(oDoc),
};
const offsetTool = createOffsetTool();
offsetTool.onActivate(facade);
offsetTool.onPointerDown(facade, v(5, 0));
ok('Ofset mesafesi nesneden sonra yazılabilir', offsetTool.onText(facade, '2'));
offsetTool.onPointerDown(facade, v(5, 3));
ok('Ofset oluştu', oDoc.entities.length === 2 && Math.abs(oDoc.entities[1].start.y - 2) < 1e-9);

// --- yardımcılar ---
const near = (a, b) => Math.abs(a - b) < 1e-9;
const at = (p, x, y) => near(p.x, x) && near(p.y, y);
const facadeFor = (d) => {
  let sel = [];
  const f = {
    doc: () => d, worldTol: () => 0.2, currentLayerId: () => d.currentLayerId, ortho: () => false,
    selection: () => sel, selectionEntities: () => d.entities.filter((e) => sel.includes(e.id)),
    setSelection: (ids) => { sel = withGroups(d, ids); },
    setPrompt() {}, setPreview() {}, status() {}, setHover() {}, finishTool() {}, execute: (c) => c.exec(d),
  };
  return f;
};
const left = { button: 0, shift: false };

// --- kopyala: kopya hedefe gider, asıl yerinde kalır ---
const cDoc = newDocument();
cDoc.entities.push({ ...line, id: 'c1' });
const cf = facadeFor(cDoc);
cf.setSelection(['c1']);
const copy = createTransformTool('copy', 'KOPYALA');
copy.onActivate(cf);
copy.onPointerDown(cf, v(0, 0), left);
copy.onPointerDown(cf, v(3, 4), left);
ok('Kopya hedefe taşınır', cDoc.entities.length === 2 && at(cDoc.entities[1].start, 3, 4) && at(cDoc.entities[0].start, 0, 0));

// --- aynala ---
const M = (e) => mirrorEntity(e, v(0, 0), v(0, 5)); // y ekseni
ok('Çizgi aynası', at(M(line).end, -10, 0));
const mArc = M({ type: 'arc', id: 'a', layerId: 'L0', center: v(2, 0), radius: 1, start: 0, end: Math.PI / 2 });
ok('Yay aynası', at(mArc.center, -2, 0) && near(mArc.start, Math.PI / 2) && near(mArc.end, Math.PI));
const mText = M({ ...text, position: v(2, 0), height: 1, value: 'AB' });
ok('Yazı aynada okunur kalır', near(mText.rotation, 0) && at(mText.position, -2 - 1.24, 0));
const dText = mirrorEntity({ ...text, position: v(0, 2), height: 1, value: 'AB' }, v(0, 0), v(5, 0));
ok('Yazı yatay eksende baş aşağı olmaz', near(dText.rotation, 0) && at(dText.position, 0, -3));
ok('Ölçü aynası', near(M(dim).offset, -1.5) && at(M(dim).b, -10, 0));
const twice = M(M({ type: 'dimAngular', id: 'd', layerId: 'L0', vertex: v(1, 1), a: v(3, 1), b: v(1, 4), radius: 1 }));
ok('İki kez aynalama aslını verir', at(twice.vertex, 1, 1) && at(twice.a, 3, 1) && at(twice.b, 1, 4));
const mDoc = newDocument();
mDoc.entities.push({ ...line, id: 'm1' });
const mf = facadeFor(mDoc);
mf.setSelection(['m1']);
const mirror = createMirrorTool();
mirror.onActivate(mf);
mirror.onPointerDown(mf, v(0, 1), left);
mirror.onPointerDown(mf, v(1, 1), left);
ok('Aynala aracı', mDoc.entities.length === 2 && at(mDoc.entities[1].start, 0, 2));

// --- SVG yayı doğru tarafa kıvrılır ---
const aDoc = newDocument();
aDoc.entities.push({ type: 'arc', id: 'a', layerId: 'L0', center: v(0, 0), radius: 1, start: 0, end: Math.PI / 2 });
ok('SVG yay yönü', / 0 0 0 /.test(exportSVG(aDoc).match(/A [^"]+/)[0]));

// --- mobilya ve gruplar ---
for (const unit of ['m', 'cm', 'mm']) {
  const fDoc = newDocument();
  fDoc.units = unit;
  const parts = createFurniture(fDoc, 'yatak2', v(0, 0), Math.PI / 2);
  const bb = parts.map(entityBBox).reduce((a, b) => ({
    min: v(Math.min(a.min.x, b.min.x), Math.min(a.min.y, b.min.y)), max: v(Math.max(a.max.x, b.max.x), Math.max(a.max.y, b.max.y)),
  }));
  const k = { m: 1, cm: 100, mm: 1000 }[unit];
  ok(`Yatak ölçüsü (${unit})`, Math.abs(bb.max.x - bb.min.x - 2 * k) < 1e-6 && Math.abs(bb.max.y - bb.min.y - 1.6 * k) < 1e-6);
}
ok('Kitaplık kimlikleri tekil', new Set(FURNITURE.map((f) => f.id)).size === FURNITURE.length);
const gDoc = newDocument();
const gf = facadeFor(gDoc);
const placer = createFurnitureTool('masa4');
placer.onActivate(gf);
placer.onPointerMove(gf, v(1, 1), left);
const before = gDoc.nextId;
placer.onPointerMove(gf, v(2, 2), left);
ok('Önizleme kimlik harcamaz', gDoc.nextId === before && gDoc.entities.length === 0);
placer.onPointerDown(gf, v(2, 2), left);
const size = gDoc.entities.length;
ok('Mobilya grup olarak seçilir', size > 1 && withGroups(gDoc, [gDoc.entities[0].id]).length === size);
const clones = assignNewIds(gDoc, JSON.parse(JSON.stringify(gDoc.entities)));
ok('Kopya ayrı grup olur', clones[0].groupId !== gDoc.entities[0].groupId && new Set(clones.map((c) => c.groupId)).size === 1);

// --- şablonlar ---
for (const t of TEMPLATES) {
  const d = t.create();
  const ids = d.entities.map((e) => e.id);
  ok(`Şablon ${t.id}: kimlikler tekil`, new Set(ids).size === ids.length);
  ok(`Şablon ${t.id}: katmanlar geçerli`, d.entities.every((e) => d.layers.some((l) => l.id === e.layerId)));
  ok(`Şablon ${t.id}: kaydet/aç`, parseDocument(serializeDocument(d)).doc.entities.length === ids.length);
}
const studio = TEMPLATES[0].create();
ok('Döşeme üstündeki mobilya seçilebilir', pickEntity(studio, v(4.05, 4.5), 0.1)?.name === 'Çift kişilik yatak');

// --- metraj ---
const metrajDoc = newDocument();
metrajDoc.units = 'cm';
metrajDoc.entities.push(
  { id: 'e1', layerId: 'L0', type: 'solid', kind: 'wall', path: [v(0, 0), v(400, 0), v(400, 300)], closedPath: false, thickness: 20, baseZ: 0, height: 250 },
  { id: 'e2', layerId: 'L0', type: 'solid', kind: 'slab', outline: [v(0, 0), v(400, 0), v(400, 300), v(0, 300)], baseZ: 0, height: 10 },
);
metrajDoc.nextId = 3;
const door = createFurniture(metrajDoc, 'kapi', v(0, 0));
const sofas = createFurniture(metrajDoc, 'koltuk3', v(100, 100));
const sofas2 = assignNewIds(metrajDoc, JSON.parse(JSON.stringify(sofas)));
metrajDoc.entities.push(...door, ...sofas, ...sofas2);
const qty = (key, d = metrajDoc) => Math.round((takeoff(d).find((r) => r.key === key)?.qty ?? 0) * 1000) / 1000;
// 90 cm'lik kapının yarısı duvarın başlangıcından dışarı taşar: yalnız 45 cm düşülür
ok('Metraj: santimetre çizim metreye çevrilir', qty('duvar-uzunluk') === 7 && qty('duvar-yuzey') === 33.11 && qty('duvar-hacim') === 3.311);
ok('Metraj: döşeme', qty('doseme-alan') === 12 && qty('doseme-hacim') === 1.2);
ok('Metraj: kapı ve kopyalanan mobilya adedi', qty('adet-kapi') === 1 && qty('adet-koltuk3') === 2);
for (const e of metrajDoc.entities) e.groupId = 'hepsi';
ok('Metraj: birlikte gruplamak adedi bozmaz', qty('adet-koltuk3') === 2 && qty('adet-koltuk3', parseDocument(serializeDocument(metrajDoc)).doc) === 2);
ok('Metraj: toplam ve CSV', takeoffTotal(takeoff(metrajDoc), { 'doseme-alan': 100.5 }) === 1206 && takeoffCSV(takeoff(metrajDoc), { 'doseme-alan': 100.5 }).includes('Döşeme alanı;12,00;m²;100,50;1206,00'));
metrajDoc.layers[0].visible = false;
ok('Metraj: gizli katman sayılmaz', takeoff(metrajDoc).length === 0);
const studioQty = takeoff(TEMPLATES[0].create());
ok('Metraj: şablondaki kapılar', studioQty.find((r) => r.key === 'adet-kapi')?.qty === 2);

// --- kapı ve pencere boşluğu ---
const boslukDoc = (units, closed, ...items) => {
  const d = newDocument();
  d.units = units;
  const k = units === 'cm' ? 100 : 1;
  d.entities.push({ id: 'e1', layerId: 'L0', type: 'solid', kind: 'wall', path: [v(0, 0), v(5 * k, 0), v(5 * k, 4 * k), v(0, 4 * k)], closedPath: closed, thickness: 0.2 * k, baseZ: 0, height: 2.8 * k });
  d.nextId = 2;
  for (const [id, x, y, deg = 0] of items) d.entities.push(...createFurniture(d, id, v(x * k, y * k), (deg * Math.PI) / 180));
  return d;
};
const bosluk = (d, h) => Math.round((takeoff(d, h).find((r) => r.key === 'duvar-bosluk')?.qty ?? 0) * 1000) / 1000;
for (const units of ['m', 'cm']) {
  const d = boslukDoc(units, true, ['kapi', 2, 0], ['kapi2', 5, 2, -90], ['pencere', 0, 2, 90]);
  ok(`Boşluk: kapı, çift kapı ve kapanan kenardaki pencere (${units})`, bosluk(d) === 6.69 && qty('duvar-yuzey', d) === 87.42 && qty('duvar-hacim', d) === 8.742);
}
ok('Boşluk: aynalı kapı da duvar yönünde ölçülür', (() => {
  const d = boslukDoc('m', true, ['kapi', 4.9, 2]);
  d.entities.push({ id: 'x1', layerId: 'L0', type: 'line', itemId: 'kapi', start: v(2, 0), end: v(2, 0.9) }, { id: 'x2', layerId: 'L0', type: 'arc', center: v(2, 0), radius: 0.9, start: Math.PI / 2, end: Math.PI });
  return bosluk(d) === 1.89;
})());
ok('Boşluk: duvara değmeyen ya da duvara dik duran parça düşülmez', bosluk(boslukDoc('m', true, ['pencere', 2.5, 2], ['pencere', 2.5, 0, 90])) === 0);
ok('Boşluk: açık bırakılmış kenar düşülmez', bosluk(boslukDoc('m', false, ['kapi', 0, 2, 90])) === 0);
ok('Boşluk: yükseklik değişir, 0 düşmez, duvardan yüksek olamaz', bosluk(boslukDoc('m', true, ['kapi', 2, 0]), { door: 0, window: 1 }) === 0 && bosluk(boslukDoc('m', true, ['kapi', 2, 0]), { door: 9, window: 1 }) === 2.52);
ok('Boşluk: şablonda kesilmiş kapılar değil, yalnız pencereler düşülür', bosluk(TEMPLATES[0].create()) === 2.88);

// --- projeler ---
const mem = new Map();
const kv = { getItem: (k) => mem.get(k) ?? null, setItem: (k, x) => mem.set(k, x), removeItem: (k) => mem.delete(k) };
const ps = new ProjectStore(kv);
const p1 = ps.save(null, { ...newDocument(), name: 'Ev' }, 1000);
const p2 = ps.save(null, { ...newDocument(), name: 'Ofis' }, 1000);
ok('Aynı anda iki proje ayrı kalır', p1 !== p2 && ps.list().length === 2);
ps.save(p1, { ...newDocument(), name: 'Ev 2' }, 2000);
ok('Kaydet üstüne yazar, en yeni başta', ps.list().length === 2 && ps.list()[0].name === 'Ev 2' && ps.load(p1).name === 'Ev 2');
const p3 = ps.duplicate(p1, 3000);
ok('Kopya proje', ps.load(p3).name === 'Ev 2 (kopya)' && ps.list().length === 3);
ps.setActive(p1);
ps.remove(p1);
ok('Silinen proje gider', ps.load(p1) === null && ps.activeId === null && ps.list().length === 2);
kv.setItem('cizer:projeler', 'bozuk');
ok('Bozuk dizin çökertmez', ps.list().length === 0);

console.log(`\nSONUÇ: ${pass} başarılı, ${fail} hatalı`);
if (fail > 0) process.exit(1);
