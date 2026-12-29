// Ana uygulama kabuğu: üst çubuk, araç çubuğu, görünüm alanı, yan panel, durum çubuğu
import React, { useEffect, useRef, useState } from 'react';
import { store, useApp, View3DState } from './store/app';
import { Icon } from './components/Icons';
import { Toolbar } from './components/Toolbar';
import { CommandBar } from './components/CommandBar';
import { LayerPanel } from './components/LayerPanel';
import { PropertyPanel } from './components/PropertyPanel';
import { StatusBar } from './components/StatusBar';
import { ContextMenu } from './components/ContextMenu';
import { Dialogs } from './components/Dialogs';
import { Viewport2D, exportCanvas2D } from './canvas/Viewport2D';
import { Viewport3D } from './three/Viewport3D';

function ViewTabs(): React.ReactElement {
  const s = useApp();
  return (
    <div className="view-tabs" role="tablist" aria-label="Görünüm">
      <button
        type="button"
        role="tab"
        aria-selected={s.state.mode === '2d'}
        className={s.state.mode === '2d' ? 'active' : ''}
        onClick={() => store.setMode('2d')}
      >
        2B Çizim
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={s.state.mode === '3d'}
        className={s.state.mode === '3d' ? 'active' : ''}
        onClick={() => store.setMode('3d')}
      >
        3B Model
      </button>
    </div>
  );
}

function FileMenu(): React.ReactElement {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!open) return;
    const close = (ev: PointerEvent) => {
      // menü dışına basınca kapat; menü öğesine basma kapanmayı tetiklemesin (click hedefi kaybolmasın)
      if (!wrapRef.current?.contains(ev.target as Node)) setOpen(false);
    };
    window.addEventListener('pointerdown', close);
    return () => window.removeEventListener('pointerdown', close);
  }, [open]);

  const item = (label: string, action: () => void): React.ReactElement => (
    <button
      type="button"
      className="menu-item"
      onClick={(e) => {
        e.stopPropagation();
        setOpen(false);
        action();
      }}
    >
      {label}
    </button>
  );

  return (
    <div className="menu-wrap" ref={wrapRef}>
      <button type="button" className="top-btn" title="Dosya" aria-label="Dosya menüsü" onClick={() => setOpen((o) => !o)}>
        <Icon name="menu" />
      </button>
      {open && (
        <div className="dropdown" role="menu">
          {item('Yeni Çizim', () => store.openDialog('new'))}
          {item('Projelerim', () => store.openDialog('projects'))}
          {item('Aç (JSON)', () => store.openFile())}
          {item('DXF İçe Aktar', () => store.openFile('dxf'))}
          {item('Metraj ve Maliyet', () => store.openDialog('takeoff'))}
          <div className="menu-sep" />
          {item('Kaydet (JSON)', () => store.saveJSON())}
          <div className="menu-label">Dışa Aktar</div>
          {item('PDF (A4)', () => store.exportFile('pdf'))}
          {item('SVG', () => store.exportFile('svg'))}
          {item('PNG (görünüm)', () => store.exportFile('png', exportCanvas2D ?? undefined))}
          {item('DXF', () => store.exportFile('dxf'))}
          {item('OBJ (3B)', () => store.exportFile('obj'))}
          {item('glTF (3B)', () => store.exportFile('gltf'))}
          <div className="menu-sep" />
          {item('Ayarlar', () => store.openDialog('settings'))}
          {item('Hakkında / Kısayollar', () => store.openDialog('about'))}
        </div>
      )}
    </div>
  );
}

function Controls3D(): React.ReactElement | null {
  const s = useApp();
  if (s.state.mode !== '3d') return null;
  const v3: View3DState = s.state.view3d;
  const seg = (label: string, cur: string, val: string, onSel: () => void): React.ReactElement => (
    <button type="button" className={`seg-btn${cur === val ? ' active' : ''}`} onClick={onSel}>
      {label}
    </button>
  );
  return (
    <div className="controls3d">
      <div className="seg-group" role="group" aria-label="Görünüm modu">
        {seg('Tel Kafes', v3.renderMode, 'wireframe', () => store.set3D({ renderMode: 'wireframe' }))}
        {seg('Gölgeli', v3.renderMode, 'shaded', () => store.set3D({ renderMode: 'shaded' }))}
        {seg('Gerçekçi', v3.renderMode, 'realistic', () => store.set3D({ renderMode: 'realistic' }))}
      </div>
      <div className="seg-group" role="group" aria-label="Kamera">
        {seg('Perspektif', v3.camera, 'perspective', () => store.set3D({ camera: 'perspective' }))}
        {seg('Ortografik', v3.camera, 'ortho', () => store.set3D({ camera: 'ortho' }))}
      </div>
      <div className="seg-group" role="group" aria-label="Standart görünümler">
        {seg('Plan', v3.view, 'plan', () => store.set3D({ view: 'plan' }))}
        {seg('Cephe', v3.view, 'front', () => store.set3D({ view: 'front' }))}
        {seg('Sol', v3.view, 'left', () => store.set3D({ view: 'left' }))}
        {seg('Sağ', v3.view, 'right', () => store.set3D({ view: 'right' }))}
        {seg('İzo', v3.view, 'iso', () => store.set3D({ view: 'iso' }))}
      </div>
      <label className="section-toggle" title="Kesit düzlemi (X)">
        <input
          type="checkbox"
          checked={v3.sectionOn}
          onChange={(e) => store.set3D({ sectionOn: e.target.checked })}
        />
        Kesit
      </label>
      {v3.sectionOn && (
        <input
          type="range"
          className="section-slider"
          min={-100}
          max={100}
          step={0.5}
          value={v3.sectionPos}
          onChange={(e) => store.set3D({ sectionPos: parseFloat(e.target.value) })}
          aria-label="Kesit konumu"
        />
      )}
    </div>
  );
}

export function AppShell(): React.ReactElement {
  const s = useApp();
  const [panelTab, setPanelTab] = useState<'layers' | 'props'>('props');
  const [panelOpen, setPanelOpen] = useState(false);

  useEffect(() => {
    const down = (e: KeyboardEvent) => store.onGlobalKeyDown(e);
    window.addEventListener('keydown', down);
    return () => window.removeEventListener('keydown', down);
  }, []);

  const docName = s.state.doc.name;

  return (
    <div className={`app theme-${s.state.theme}`} data-theme={s.state.theme}>
      <header className="top-bar">
        <div className="brand" title="Çizer">
          <Icon name="logo" size={20} />
          <span className="brand-name">Çizer</span>
          <span className="doc-name" title="Çizim adı">{docName}</span>
        </div>
        <CommandBar />
        <div className="top-actions">
          <ViewTabs />
          <button
            type="button"
            className="top-btn"
            title={s.state.theme === 'dark' ? 'Açık tema' : 'Koyu tema'}
            aria-label="Tema değiştir"
            onClick={() => store.setTheme(s.state.theme === 'dark' ? 'light' : 'dark')}
          >
            <Icon name={s.state.theme === 'dark' ? 'sun' : 'moon'} />
          </button>
          <button
            type="button"
            className="top-btn panel-toggle"
            title="Panelleri göster/gizle"
            aria-label="Paneller"
            onClick={() => setPanelOpen((o) => !o)}
          >
            <Icon name="panel" />
          </button>
          <FileMenu />
        </div>
      </header>

      <main className="main-area">
        <Toolbar />
        <section className="stage">
          <Controls3D />
          <div className="viewport-container">
            <div className={`viewport-slot${s.state.mode === '2d' ? '' : ' hidden'}`}>
              <Viewport2D />
            </div>
            <div className={`viewport-slot${s.state.mode === '3d' ? '' : ' hidden'}`}>
              <Viewport3D />
            </div>
          </div>
        </section>
        <aside className={`side-panel${panelOpen ? ' open' : ''}`}>
          <div className="panel-tabs" role="tablist">
            <button type="button" role="tab" aria-selected={panelTab === 'props'} className={panelTab === 'props' ? 'active' : ''} onClick={() => setPanelTab('props')}>
              Özellikler
            </button>
            <button type="button" role="tab" aria-selected={panelTab === 'layers'} className={panelTab === 'layers' ? 'active' : ''} onClick={() => setPanelTab('layers')}>
              Katmanlar
            </button>
          </div>
          <div className="panel-content">
            {panelTab === 'props' ? <PropertyPanel /> : <LayerPanel />}
          </div>
        </aside>
      </main>

      <StatusBar />
      <Dialogs />
      <ContextMenu />
    </div>
  );
}
