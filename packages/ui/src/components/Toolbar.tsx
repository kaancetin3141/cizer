// Sol araç çubuğu (2B ve 3B araç grupları)
import React from 'react';
import { ToolName } from '@cizer/core';
import { store, useApp } from '../store/app';
import { Icon, IconName } from './Icons';

interface ToolDef {
  tool: ToolName;
  icon: IconName;
  label: string;
  key?: string;
}

const DRAW_TOOLS: ToolDef[] = [
  { tool: 'line', icon: 'line', label: 'Çizgi', key: 'L' },
  { tool: 'polyline', icon: 'polyline', label: 'Çoklu Çizgi', key: 'PL' },
  { tool: 'rect', icon: 'rect', label: 'Dikdörtgen', key: 'REC' },
  { tool: 'circle', icon: 'circle', label: 'Daire', key: 'C' },
  { tool: 'arc', icon: 'arc', label: 'Yay', key: 'A' },
  { tool: 'text', icon: 'text', label: 'Metin', key: 'T' },
];

const DIM_TOOLS: ToolDef[] = [
  { tool: 'dimLinear', icon: 'dim', label: 'Doğrusal Ölçü', key: 'DL' },
  { tool: 'dimAngular', icon: 'dimAng', label: 'Açısal Ölçü', key: 'DA' },
];

const MODIFY_TOOLS: ToolDef[] = [
  { tool: 'move', icon: 'move', label: 'Taşı', key: 'M' },
  { tool: 'copy', icon: 'copy', label: 'Kopyala', key: 'CO' },
  { tool: 'rotate', icon: 'rotate', label: 'Döndür', key: 'RO' },
  { tool: 'scale', icon: 'scale', label: 'Ölçekle', key: 'S' },
  { tool: 'mirror', icon: 'mirror', label: 'Aynala', key: 'MI' },
  { tool: 'offset', icon: 'offset', label: 'Ofset', key: 'O' },
  { tool: 'trim', icon: 'trim', label: 'Kırp', key: 'TR' },
  { tool: 'erase', icon: 'erase', label: 'Sil', key: 'E' },
];

const SOLID_TOOLS: ToolDef[] = [
  { tool: 'pushpull', icon: 'pushpull', label: 'Push/Pull (yükseklik çek)', key: 'PP' },
  { tool: 'wall', icon: 'wall', label: 'Duvar Oluştur (2B seçimden)', key: 'DUVAR' },
  { tool: 'slab', icon: 'slab', label: 'Döşeme Oluştur (2B seçimden)' },
  { tool: 'roof', icon: 'roof', label: 'Çatı Oluştur (2B seçimden)' },
  { tool: 'box', icon: 'box', label: 'Kutu', key: 'KUTU' },
  { tool: 'cylinder', icon: 'cylinder', label: 'Silindir', key: 'CYL' },
  { tool: 'prism', icon: 'prism', label: 'Prizma', key: 'PRİZMA' },
];

function ToolButton({ def, active }: { def: ToolDef; active: boolean }): React.ReactElement {
  return (
    <button
      type="button"
      className={`tool-btn${active ? ' active' : ''}`}
      title={def.key ? `${def.label} (${def.key})` : def.label}
      aria-label={def.label}
      onClick={() => store.setTool(def.tool)}
    >
      <Icon name={def.icon} />
    </button>
  );
}

function Sep(): React.ReactElement {
  return <div className="tool-sep" role="separator" />;
}

export function Toolbar(): React.ReactElement {
  const s = useApp();
  const tool = s.state.toolName;
  return (
    <nav className="toolbar" aria-label="Araç çubuğu">
      <ToolButton def={{ tool: 'select', icon: 'select', label: 'Seç' }} active={tool === 'select'} />
      <Sep />
      {s.state.mode === '2d' ? (
        <>
          {DRAW_TOOLS.map((d) => (
            <ToolButton key={d.tool} def={d} active={tool === d.tool} />
          ))}
          <button
            type="button"
            className={`tool-btn${tool === 'furniture' ? ' active' : ''}`}
            title="Mobilya ve Yapı Kitaplığı (MOBİLYA)"
            aria-label="Mobilya Kitaplığı"
            onClick={() => store.openDialog('furniture')}
          >
            <Icon name="furniture" />
          </button>
          <Sep />
          {DIM_TOOLS.map((d) => (
            <ToolButton key={d.tool} def={d} active={tool === d.tool} />
          ))}
          <Sep />
          {MODIFY_TOOLS.map((d) => (
            <ToolButton key={d.tool} def={d} active={tool === d.tool} />
          ))}
        </>
      ) : (
        <>
          {SOLID_TOOLS.map((d) => (
            <ToolButton key={d.tool} def={d} active={tool === d.tool} />
          ))}
          <Sep />
          {MODIFY_TOOLS.filter((d) => d.tool === 'erase').map((d) => (
            <ToolButton key={d.tool} def={d} active={tool === d.tool} />
          ))}
        </>
      )}
      <Sep />
      <button
        type="button"
        className={`tool-btn${!s.state.canUndo ? ' disabled' : ''}`}
        title="Geri Al (Ctrl+Z)"
        aria-label="Geri Al"
        onClick={() => store.undo()}
        disabled={!s.state.canUndo}
      >
        <Icon name="undo" />
      </button>
      <button
        type="button"
        className={`tool-btn${!s.state.canRedo ? ' disabled' : ''}`}
        title="Yinele (Ctrl+Y)"
        aria-label="Yinele"
        onClick={() => store.redo()}
        disabled={!s.state.canRedo}
      >
        <Icon name="redo" />
      </button>
      <button type="button" className="tool-btn" title="Tümünü Göster (sığdır)" aria-label="Tümünü Göster" onClick={() => store.fitView()}>
        <Icon name="fit" />
      </button>
    </nav>
  );
}
