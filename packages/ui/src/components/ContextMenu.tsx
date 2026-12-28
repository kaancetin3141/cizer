// Sağ tık / uzun basma bağlam menüsü
import React, { useEffect, useRef } from 'react';
import { ToolName } from '@cizer/core';
import { store, useApp } from '../store/app';

export function ContextMenu(): React.ReactElement | null {
  const s = useApp();
  const menu = s.state.contextMenu;
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menu) return;
    const close = (ev: MouseEvent) => {
      if (ref.current && !ref.current.contains(ev.target as Node)) store.closeContextMenu();
    };
    const esc = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') store.closeContextMenu();
    };
    window.addEventListener('pointerdown', close, { capture: true });
    window.addEventListener('keydown', esc);
    return () => {
      window.removeEventListener('pointerdown', close, { capture: true });
      window.removeEventListener('keydown', esc);
    };
  }, [menu]);

  if (!menu) return null;

  const sel = s.state.selection;
  const items: { label: string; hint?: string; action: () => void; danger?: boolean }[] = [];

  if (sel.length > 0) {
    items.push(
      { label: 'Taşı', hint: 'M', action: () => store.setTool('move') },
      { label: 'Kopyala', hint: 'CO', action: () => store.setTool('copy') },
      { label: 'Döndür', hint: 'RO', action: () => store.setTool('rotate') },
      { label: 'Ölçekle', hint: 'S', action: () => store.setTool('scale') },
      { label: 'Aynala', hint: 'MI', action: () => store.setTool('mirror') },
      { label: 'Ofset', hint: 'O', action: () => store.setTool('offset') },
      { label: 'Kırp', hint: 'TR', action: () => store.setTool('trim') },
      ...(sel.length > 1 ? [{ label: 'Grupla', action: () => store.groupSelection() }] : []),
      ...(s.state.doc.entities.some((e) => e.groupId && sel.includes(e.id)) ? [{ label: 'Grubu Çöz', action: () => store.ungroupSelection() }] : []),
      { label: 'Sil', hint: 'Del', action: () => store.deleteSelection(), danger: true },
    );
  } else {
    if (s.state.lastCommand) {
      items.push({ label: `Son komutu yinele (${s.state.lastCommand.toUpperCase()})`, hint: 'Enter', action: () => store.onCommandInput(s.state.lastCommand ?? '') });
    }
    items.push({ label: 'Tümünü Seç', hint: 'Ctrl+A', action: () => store.selectAll() });
  }
  items.push(
    { label: 'Tümünü Göster', hint: '', action: () => { store.fitView(); store.setMode('2d'); } },
    { label: 'Ayarlar', action: () => store.openDialog('settings') },
    { label: 'Hakkında / Kısayollar', action: () => store.openDialog('about') },
  );

  const style: React.CSSProperties = {
    left: Math.min(menu.x, window.innerWidth - 230),
    top: Math.min(menu.y, window.innerHeight - items.length * 34 - 20),
  };

  return (
    <div ref={ref} className="context-menu" style={style} role="menu">
      {items.map((it, i) => (
        <button
          key={i}
          type="button"
          className={`context-item${it.danger ? ' danger' : ''}`}
          role="menuitem"
          onClick={() => {
            store.closeContextMenu();
            it.action();
          }}
        >
          <span>{it.label}</span>
          <span className="context-hint">{it.hint}</span>
        </button>
      ))}
      {s.state.toolName === 'polyline' && (
        <button
          type="button"
          className="context-item"
          onClick={() => {
            store.closeContextMenu();
            store.onCommandInput('KAPAT');
          }}
        >
          <span>Çoklu çizgiyi kapat</span>
          <span className="context-hint">K</span>
        </button>
      )}
    </div>
  );
}
