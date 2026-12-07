// Alt durum çubuğu: koordinatlar, ızgara/snap/ortho, birim, ölçek, yakınlaştırma
import React, { useEffect } from 'react';
import { fmtNumber } from '@cizer/core';
import { store, useApp } from '../store/app';
import { Icon } from './Icons';

function Toggle({ on, label, title, onClick }: { on: boolean; label: string; title: string; onClick: () => void }): React.ReactElement {
  return (
    <button type="button" className={`status-toggle${on ? ' on' : ''}`} title={title} onClick={onClick} aria-pressed={on}>
      {label}
    </button>
  );
}

export function StatusBar(): React.ReactElement {
  const s = useApp();
  const st = s.state;

  // durum mesajını birkaç saniye sonra temizle
  useEffect(() => {
    if (!st.status) return;
    const t = setTimeout(() => store.clearStatus(), 5000);
    return () => clearTimeout(t);
  }, [st.status]);

  const cursor = st.cursor;
  const unit = st.doc.units;
  const scalePct = st.viewport.scale;
  const layer = st.doc.layers.find((l) => l.id === st.doc.currentLayerId);

  return (
    <footer className="status-bar" role="status">
      <span className="status-msg" title={st.status}>{st.status || ''}</span>
      <span className="status-coords">
        {cursor ? `X: ${fmtNumber(cursor.x, unit)}  Y: ${fmtNumber(cursor.y, unit)}` : 'X: —  Y: —'}
      </span>
      <span className="status-group">
        <Toggle on={st.settings.showGrid} label="IZGARA" title="Izgara (F7)" onClick={() => store.toggleSetting('showGrid')} />
        <Toggle on={st.settings.snapGrid} label="SNAP" title="Izgara yakalama (F9)" onClick={() => store.toggleSetting('snapGrid')} />
        <Toggle on={st.settings.ortho} label="ORTHO" title="Doğrultma (F8)" onClick={() => store.toggleSetting('ortho')} />
      </span>
      <span className="status-group">
        <label className="status-select" title="Birim">
          <select
            value={unit}
            onChange={(e) => store.setDocProps({ units: e.target.value })}
            aria-label="Birim"
          >
            <option value="mm">mm</option>
            <option value="cm">cm</option>
            <option value="m">m</option>
          </select>
        </label>
        <label className="status-select" title="Ölçek">
          <select
            value={String(st.doc.scale)}
            onChange={(e) => store.setDocProps({ scale: parseInt(e.target.value, 10) })}
            aria-label="Ölçek"
          >
            {[20, 25, 50, 100, 200, 500, 1000].map((sc) => (
              <option key={sc} value={sc}>1:{sc}</option>
            ))}
          </select>
        </label>
      </span>
      <span className="status-item" title="Yakınlaştırma">
        <Icon name="fit" size={12} /> %{scalePct >= 1 ? Math.round(scalePct) : scalePct.toFixed(2)}
      </span>
      <span className="status-item" title="Varlık sayısı">{st.doc.entities.length} nesne</span>
      <span className="status-layer" title="Aktif katman">
        Katman: {layer?.name ?? '—'}
      </span>
    </footer>
  );
}
