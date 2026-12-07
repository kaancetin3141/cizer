// Özellik paneli: seçime göre varlık özellikleri veya belge ayarları
import React from 'react';
import {
  Entity, setPropsCmd, batchCmd, unitDecimals, fmtLength,
} from '@cizer/core';
import { store, useApp } from '../store/app';

function NumField({ label, value, onCommit, step }: { label: string; value: number; onCommit: (n: number) => void; step?: number }): React.ReactElement {
  const [text, setText] = React.useState(String(round(value)));
  React.useEffect(() => {
    setText(String(round(value)));
  }, [value]);
  return (
    <label className="prop-row">
      <span>{label}</span>
      <input
        type="number"
        step={step ?? 'any'}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => {
          const n = parseFloat(text);
          if (Number.isFinite(n) && Math.abs(n - value) > 1e-9) onCommit(n);
          else setText(String(round(value)));
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        }}
      />
    </label>
  );
}

const round = (n: number): number => Math.round(n * 1e6) / 1e6;

const KIND_LABEL: Record<string, string> = {
  wall: 'Duvar', slab: 'Döşeme', roof: 'Çatı', box: 'Kutu', cylinder: 'Silindir', prism: 'Prizma',
};

export function PropertyPanel(): React.ReactElement {
  const s = useApp();
  const st = s.state;
  const sel = st.selection
    .map((id) => st.doc.entities.find((e) => e.id === id))
    .filter((e): e is Entity => !!e);

  const setEntityProp = (id: string, patch: Record<string, unknown>, label = 'Özellik') => {
    store.execute(setPropsCmd(id, patch, label));
  };

  const setCommonProp = (patch: Record<string, unknown>, label: string) => {
    if (sel.length === 0) return;
    store.execute(batchCmd(sel.map((e) => setPropsCmd(e.id, patch, label)), label));
  };

  const layerSelect = (
    <label className="prop-row">
      <span>Katman</span>
      <select
        value={sel.length === 1 ? sel[0].layerId : ''}
        onChange={(e) => setCommonProp({ layerId: e.target.value }, 'Katman Değiştir')}
      >
        <option value="" disabled>
          {sel.length > 1 ? `${sel.length} nesne` : 'Seç'}
        </option>
        {st.doc.layers.map((l) => (
          <option key={l.id} value={l.id}>{l.name}</option>
        ))}
      </select>
    </label>
  );

  if (sel.length === 0) {
    // belge özellikleri
    return (
      <div className="panel-section">
        <div className="panel-head">
          <span>Belge</span>
        </div>
        <div className="prop-list">
          <label className="prop-row">
            <span>Ad</span>
            <input
              type="text"
              value={st.doc.name}
              onChange={(e) => store.setDocProps({ name: e.target.value })}
            />
          </label>
          <label className="prop-row">
            <span>Birim</span>
            <select value={st.doc.units} onChange={(e) => store.setDocProps({ units: e.target.value })}>
              <option value="mm">Milimetre (mm)</option>
              <option value="cm">Santimetre (cm)</option>
              <option value="m">Metre (m)</option>
            </select>
          </label>
          <label className="prop-row">
            <span>Ölçek</span>
            <select value={String(st.doc.scale)} onChange={(e) => store.setDocProps({ scale: parseInt(e.target.value, 10) })}>
              {[20, 25, 50, 100, 200, 500, 1000].map((sc) => (
                <option key={sc} value={sc}>1:{sc}</option>
              ))}
            </select>
          </label>
          <p className="prop-hint">
            Bir nesne seçtiğinizde özellikleri burada görünür. Seçim yokken belge ayarları gösterilir.
          </p>
        </div>
      </div>
    );
  }

  if (sel.length > 1) {
    return (
      <div className="panel-section">
        <div className="panel-head">
          <span>Seçim ({sel.length} nesne)</span>
        </div>
        <div className="prop-list">
          {layerSelect}
          <ColorRow
            color={undefined}
            onByLayer={() => setCommonProp({ color: undefined }, 'Renk')}
            onColor={(c) => setCommonProp({ color: c }, 'Renk')}
          />
          <p className="prop-hint">Ortak özellikler tüm seçilen nesnelere uygulanır.</p>
        </div>
      </div>
    );
  }

  const e = sel[0];
  const d = unitDecimals(st.doc.units);

  return (
    <div className="panel-section">
      <div className="panel-head">
        <span>{entityLabel(e)}</span>
      </div>
      <div className="prop-list">
        {layerSelect}
        <ColorRow
          color={e.color}
          onByLayer={() => setEntityProp(e.id, { color: undefined }, 'Renk')}
          onColor={(c) => setEntityProp(e.id, { color: c }, 'Renk')}
        />
        {e.type === 'line' && (
          <>
            <NumField label="Başlangıç X" value={e.start.x} onCommit={(n) => setEntityProp(e.id, { start: { ...e.start, x: n } })} />
            <NumField label="Başlangıç Y" value={e.start.y} onCommit={(n) => setEntityProp(e.id, { start: { ...e.start, y: n } })} />
            <NumField label="Bitiş X" value={e.end.x} onCommit={(n) => setEntityProp(e.id, { end: { ...e.end, x: n } })} />
            <NumField label="Bitiş Y" value={e.end.y} onCommit={(n) => setEntityProp(e.id, { end: { ...e.end, y: n } })} />
            <p className="prop-hint">Uzunluk: {fmtLength(Math.hypot(e.end.x - e.start.x, e.end.y - e.start.y), st.doc.units)}</p>
          </>
        )}
        {e.type === 'polyline' && (
          <>
            <p className="prop-hint">{e.points.length} nokta {e.closed ? '(kapalı)' : '(açık)'}</p>
            <button type="button" className="prop-btn" onClick={() => setEntityProp(e.id, { closed: !e.closed }, 'Kapat')}>
              {e.closed ? 'Çoklu çizgiyi aç' : 'Çoklu çizgiyi kapat'}
            </button>
          </>
        )}
        {e.type === 'circle' && (
          <>
            <NumField label="Merkez X" value={e.center.x} onCommit={(n) => setEntityProp(e.id, { center: { ...e.center, x: n } })} />
            <NumField label="Merkez Y" value={e.center.y} onCommit={(n) => setEntityProp(e.id, { center: { ...e.center, y: n } })} />
            <NumField label="Yarıçap" value={e.radius} onCommit={(n) => setEntityProp(e.id, { radius: Math.max(1e-6, n) })} />
          </>
        )}
        {e.type === 'arc' && (
          <>
            <NumField label="Yarıçap" value={e.radius} onCommit={(n) => setEntityProp(e.id, { radius: Math.max(1e-6, n) })} />
            <p className="prop-hint">
              Başlangıç: {((e.start * 180) / Math.PI).toFixed(1)}° — Bitiş: {((e.end * 180) / Math.PI).toFixed(1)}°
            </p>
          </>
        )}
        {e.type === 'text' && (
          <>
            <label className="prop-row">
              <span>Metin</span>
              <input
                type="text"
                defaultValue={e.value}
                onBlur={(ev) => setEntityProp(e.id, { value: ev.target.value }, 'Metin Düzenle')}
              />
            </label>
            <NumField label="Yükseklik" value={e.height} onCommit={(n) => setEntityProp(e.id, { height: Math.max(1e-6, n) })} />
            <NumField label="Açı (°)" value={(e.rotation * 180) / Math.PI} onCommit={(n) => setEntityProp(e.id, { rotation: (n * Math.PI) / 180 })} />
          </>
        )}
        {e.type === 'dimLinear' && (
          <>
            <NumField label="Ölçü mesafesi" value={e.offset} onCommit={(n) => setEntityProp(e.id, { offset: n })} />
            <p className="prop-hint">Ölçülen: {fmtLength(Math.hypot(e.b.x - e.a.x, e.b.y - e.a.y), st.doc.units)}</p>
          </>
        )}
        {e.type === 'dimAngular' && (
          <p className="prop-hint">Yarıçap {e.radius.toFixed(d)}</p>
        )}
        {e.type === 'solid' && (
          <>
            <p className="prop-hint">{KIND_LABEL[e.kind] ?? e.kind}</p>
            <NumField label="Yükseklik" value={e.height} onCommit={(n) => setEntityProp(e.id, { height: Math.max(1e-6, n) }, 'Yükseklik')} />
            <NumField label="Taban Z" value={e.baseZ} onCommit={(n) => setEntityProp(e.id, { baseZ: n }, 'Taban Z')} />
            {e.kind === 'wall' && e.thickness != null && (
              <NumField label="Kalınlık" value={e.thickness} onCommit={(n) => setEntityProp(e.id, { thickness: Math.max(1e-6, n) }, 'Kalınlık')} />
            )}
            <label className="prop-row">
              <span>Renk</span>
              <input
                type="color"
                value={e.color ?? '#b7bfca'}
                onChange={(ev) => setEntityProp(e.id, { color: ev.target.value }, 'Renk')}
              />
            </label>
          </>
        )}
      </div>
    </div>
  );
}

function ColorRow({
  color,
  onByLayer,
  onColor,
}: {
  color: string | undefined;
  onByLayer: () => void;
  onColor: (c: string) => void;
}): React.ReactElement {
  return (
    <div className="prop-row color-row">
      <span>Renk</span>
      <div className="color-controls">
        <button
          type="button"
          className={`mini-btn${color == null ? ' on' : ''}`}
          title="Katman rengini kullan"
          onClick={onByLayer}
        >
          Katmandan
        </button>
        <input
          type="color"
          value={color ?? '#9aa7b5'}
          title="Özel renk"
          onChange={(e) => onColor(e.target.value)}
        />
      </div>
    </div>
  );
}

function entityLabel(e: Entity): string {
  switch (e.type) {
    case 'line': return 'Çizgi';
    case 'polyline': return 'Çoklu Çizgi';
    case 'circle': return 'Daire';
    case 'arc': return 'Yay';
    case 'text': return 'Metin';
    case 'dimLinear': return 'Doğrusal Ölçü';
    case 'dimAngular': return 'Açısal Ölçü';
    case 'solid': return `Katı — ${KIND_LABEL[e.kind] ?? e.kind}`;
  }
}
