// Çekirdek paket birim testi: dışa aktarımlar, ofset, kırpma, DXF içe aktarma
import {
  newDocument, addEntitiesCmd, v,
  exportSVG, exportPDF, exportDXF, exportOBJ, exportGLTF, serializeDocument, parseDocument,
  importDXF, offsetEntity, trimEntity, hitDistance, computeSnap,
  buildSolidMesh, createWallsFromSelection, History, createSampleDoc,
  addLayerCmd, removeLayerCmd, removeEntitiesCmd, createOffsetTool,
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

console.log(`\nSONUÇ: ${pass} başarılı, ${fail} hatalı`);
if (fail > 0) process.exit(1);
