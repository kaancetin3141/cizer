// Katman paneli: ekle, renk, kalınlık, görünürlük, kilitleme, aktif katman
import React, { useState } from 'react';
import { Layer } from '@cizer/core';
import { store, useApp } from '../store/app';
import { Icon } from './Icons';

const LINE_WIDTHS = [0.5, 1, 1.5, 2, 3];

export function LayerPanel(): React.ReactElement {
  const s = useApp();
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const doc = s.state.doc;

  const commitRename = () => {
    if (renaming && renameValue.trim()) {
      store.updateLayer(renaming, { name: renameValue.trim() });
    }
    setRenaming(null);
  };

  return (
    <div className="panel-section">
      <div className="panel-head">
        <span>Katmanlar</span>
        <button type="button" className="mini-btn" title="Yeni katman ekle" onClick={() => store.addLayer()}>
          <Icon name="plus" size={14} />
        </button>
      </div>
      <div className="layer-list">
        {doc.layers.map((l: Layer) => {
          const current = doc.currentLayerId === l.id;
          return (
            <div
              key={l.id}
              className={`layer-row${current ? ' current' : ''}`}
              onClick={() => store.setCurrentLayer(l.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === 'Enter' && store.setCurrentLayer(l.id)}
            >
              <span className={`layer-current${current ? ' on' : ''}`} title={current ? 'Aktif katman' : 'Aktif yapmak için tıkla'} />
              <input
                type="color"
                value={l.color}
                title="Katman rengi"
                onClick={(e) => e.stopPropagation()}
                onChange={(e) => store.updateLayer(l.id, { color: e.target.value })}
              />
              {renaming === l.id ? (
                <input
                  className="layer-name-input"
                  value={renameValue}
                  autoFocus
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => setRenameValue(e.target.value)}
                  onBlur={commitRename}
                  onKeyDown={(e) => {
                    e.stopPropagation();
                    if (e.key === 'Enter') commitRename();
                    if (e.key === 'Escape') setRenaming(null);
                  }}
                />
              ) : (
                <span
                  className="layer-name"
                  title={`${l.name} (yeniden adlandırmak için çift tıkla)`}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    setRenaming(l.id);
                    setRenameValue(l.name);
                  }}
                >
                  {l.name}
                </span>
              )}
              <select
                className="layer-width"
                value={String(l.lineWidth)}
                title="Çizgi kalınlığı"
                onClick={(e) => e.stopPropagation()}
                onChange={(e) => store.updateLayer(l.id, { lineWidth: parseFloat(e.target.value) })}
              >
                {LINE_WIDTHS.map((w) => (
                  <option key={w} value={w}>{w}</option>
                ))}
              </select>
              <button
                type="button"
                className={`icon-btn${l.visible ? '' : ' off'}`}
                title={l.visible ? 'Gizle' : 'Göster'}
                onClick={(e) => {
                  e.stopPropagation();
                  store.updateLayer(l.id, { visible: !l.visible });
                }}
              >
                <Icon name={l.visible ? 'eye' : 'eyeOff'} size={14} />
              </button>
              <button
                type="button"
                className={`icon-btn${l.locked ? ' on' : ''}`}
                title={l.locked ? 'Kilidi aç' : 'Kilitle'}
                onClick={(e) => {
                  e.stopPropagation();
                  store.updateLayer(l.id, { locked: !l.locked });
                }}
              >
                <Icon name={l.locked ? 'lock' : 'unlock'} size={14} />
              </button>
              <button
                type="button"
                className="icon-btn danger"
                title="Katmanı sil"
                disabled={doc.layers.length <= 1}
                onClick={(e) => {
                  e.stopPropagation();
                  store.removeLayer(l.id);
                }}
              >
                <Icon name="trash" size={14} />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
