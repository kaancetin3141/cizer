// Diyaloglar: duvar/döşeme/çatı/temel nesne oluşturma, ayarlar, yeni, hakkında
import React, { useState } from 'react';
import { metersToUnit, defaultWallHeight, defaultWallThickness } from '@cizer/core';
import { FurnitureDialog, ProjectsDialog, TemplateCards } from './LibraryDialogs';
import { TakeoffDialog } from './TakeoffDialog';
import { store, useApp } from '../store/app';
import { Icon } from './Icons';

export function Modal({ title, onClose, wide, children }: { title: string; onClose: () => void; wide?: boolean; children: React.ReactNode }): React.ReactElement {
  return (
    <div className="modal-overlay" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal${wide ? ' wide' : ''}`} role="dialog" aria-label={title}>
        <div className="modal-head">
          <span>{title}</span>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Kapat">
            <Icon name="close" size={16} />
          </button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

function NumInput({ label, value, onChange, step }: { label: string; value: number; onChange: (n: number) => void; step?: number }): React.ReactElement {
  return (
    <label className="prop-row">
      <span>{label}</span>
      <input
        type="number"
        step={step ?? 'any'}
        value={value}
        onChange={(e) => {
          const n = parseFloat(e.target.value);
          if (Number.isFinite(n)) onChange(n);
        }}
      />
    </label>
  );
}

export function Dialogs(): React.ReactElement | null {
  const s = useApp();
  const d = s.state.dialog;
  const u = s.state.doc.units;

  // duvar / döşeme / çatı parametreleri
  const [h, setH] = useState(() => defaultWallHeight(u));
  const [t, setT] = useState(() => defaultWallThickness(u));
  const [bz, setBz] = useState(0);
  const [color, setColor] = useState('#b7bfca');
  // temel nesne parametreleri
  const [pw, setPw] = useState(() => metersToUnit(1, u));
  const [pd, setPd] = useState(() => metersToUnit(1, u));
  const [pr, setPr] = useState(() => metersToUnit(0.5, u));
  const [ph, setPh] = useState(() => metersToUnit(1, u));
  const [ps, setPs] = useState(6);
  // ayarlar
  const [gridSpacing, setGridSpacing] = useState(() => s.state.settings.gridSpacing);
  const [textHeight, setTextHeight] = useState(() => s.state.settings.textHeight);

  if (!d) return null;
  const close = () => store.closeDialog();

  if (d.kind === 'wall') {
    const count = ((d.data?.ids as string[]) ?? []).length;
    return (
      <Modal title={`Duvar Oluştur (${count} eksen)`} onClose={close}>
        <NumInput label={`Yükseklik (${u})`} value={h} onChange={setH} />
        <NumInput label={`Kalınlık (${u})`} value={t} onChange={setT} />
        <NumInput label={`Taban kotu (${u})`} value={bz} onChange={setBz} />
        <label className="prop-row">
          <span>Renk</span>
          <input type="color" value={color} onChange={(e) => setColor(e.target.value)} />
        </label>
        <div className="modal-actions">
          <button type="button" className="primary" onClick={() => store.confirmDialog({ height: h, thickness: t, baseZ: bz, color })}>
            Duvarları Oluştur
          </button>
          <button type="button" onClick={close}>İptal</button>
        </div>
        <p className="prop-hint">Seçili çizgi ve çoklu çizgiler duvar ekseni olarak kullanılır. Oluşturunca 3B görünüme geçilir.</p>
      </Modal>
    );
  }

  if (d.kind === 'slab' || d.kind === 'roof') {
    const count = ((d.data?.ids as string[]) ?? []).length;
    const isSlab = d.kind === 'slab';
    return (
      <Modal title={`${isSlab ? 'Döşeme' : 'Çatı'} Oluştur (${count} kapalı şekil)`} onClose={close}>
        <NumInput label={`Kalınlık (${u})`} value={h} onChange={setH} />
        <NumInput label={`Taban kotu (${u})`} value={bz} onChange={setBz} />
        <label className="prop-row">
          <span>Renk</span>
          <input type="color" value={color} onChange={(e) => setColor(e.target.value)} />
        </label>
        <div className="modal-actions">
          <button
            type="button"
            className="primary"
            onClick={() => store.confirmDialog({ height: h, baseZ: bz, color })}
          >
            {isSlab ? 'Döşemeleri Oluştur' : 'Çatıları Oluştur'}
          </button>
          <button type="button" onClick={close}>İptal</button>
        </div>
        <p className="prop-hint">Seçili kapalı çoklu çizgiler ve daireler taban olarak kullanılır.</p>
      </Modal>
    );
  }

  if (d.kind === 'primitive') {
    const kind = (d.data?.kind as 'box' | 'cylinder' | 'prism') ?? 'box';
    const title = kind === 'box' ? 'Kutu Yerleştir' : kind === 'cylinder' ? 'Silindir Yerleştir' : 'Prizma Yerleştir';
    return (
      <Modal title={title} onClose={close}>
        {kind === 'box' && <NumInput label={`Genişlik (${u})`} value={pw} onChange={setPw} />}
        {kind === 'box' && <NumInput label={`Derinlik (${u})`} value={pd} onChange={setPd} />}
        {kind !== 'box' && <NumInput label={`Yarıçap (${u})`} value={pr} onChange={setPr} />}
        <NumInput label={`Yükseklik (${u})`} value={ph} onChange={setPh} />
        {kind === 'prism' && <NumInput label="Kenar sayısı" value={ps} onChange={(n) => setPs(Math.max(3, Math.round(n)))} step={1} />}
        <NumInput label={`Taban kotu (${u})`} value={bz} onChange={setBz} />
        <label className="prop-row">
          <span>Renk</span>
          <input type="color" value={color} onChange={(e) => setColor(e.target.value)} />
        </label>
        <div className="modal-actions">
          <button
            type="button"
            className="primary"
            onClick={() => store.confirmDialog({ width: pw, depth: pd, radius: pr, height: ph, sides: ps, color, baseZ: bz })}
          >
            Yerleştir
          </button>
          <button type="button" onClick={close}>İptal</button>
        </div>
      </Modal>
    );
  }

  if (d.kind === 'settings') {
    return (
      <Modal title="Ayarlar" onClose={close}>
        <NumInput label={`Izgara aralığı (${u})`} value={gridSpacing} onChange={setGridSpacing} />
        <NumInput label={`Varsayılan metin yüksekliği (${u})`} value={textHeight} onChange={setTextHeight} />
        <div className="check-list">
          {(
            [
              ['snapEndpoint', 'Uç nokta yakalama'],
              ['snapMidpoint', 'Orta nokta yakalama'],
              ['snapCenter', 'Merkez yakalama'],
              ['snapIntersection', 'Kesişim yakalama'],
              ['snapGrid', 'Izgara yakalama'],
              ['ortho', 'Doğrultma (ortho)'],
              ['showGrid', 'Izgarayı göster'],
              ['autosave', 'Otomatik kaydetme'],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="check-row">
              <input
                type="checkbox"
                checked={s.state.settings[key] as boolean}
                onChange={(e) => store.toggleSetting(key)}
              />
              <span>{label}</span>
            </label>
          ))}
        </div>
        <div className="modal-actions">
          <button
            type="button"
            className="primary"
            onClick={() => {
              store.updateSettings({ gridSpacing: Math.max(1e-6, gridSpacing), textHeight: Math.max(1e-6, textHeight) });
              close();
            }}
          >
            Uygula
          </button>
        </div>
      </Modal>
    );
  }

  if (d.kind === 'new') {
    return (
      <Modal title="Yeni Çizim" onClose={close} wide>
        <p>Açık çizim Projelerim'de saklanır. Boş başlayın veya bir şablon seçin.</p>
        <div className="modal-actions">
          <button type="button" className="primary" onClick={() => store.confirmDialog({})}>Boş Çizim</button>
          <button type="button" onClick={close}>İptal</button>
        </div>
        <TemplateCards />
      </Modal>
    );
  }

  if (d.kind === 'projects') return <ProjectsDialog />;
  if (d.kind === 'takeoff') return <TakeoffDialog />;
  if (d.kind === 'furniture') return <FurnitureDialog />;

  if (d.kind === 'about') {
    return (
      <Modal title="Çizer Hakkında" onClose={close}>
        <p>
          <strong>Çizer 0.1</strong> — mimarlar için 2B/3B çizim ve modelleme uygulaması.
          Tek kod tabanı: web (PWA), masaüstü (Tauri) ve mobil (Capacitor).
        </p>
        <table className="shortcut-table">
          <tbody>
            <tr><td>L, PL, REC, C, A, T</td><td>Çizgi, çoklu çizgi, dikdörtgen, daire, yay, metin</td></tr>
            <tr><td>DL, DA</td><td>Doğrusal / açısal ölçü</td></tr>
            <tr><td>M, CO, RO, S, O, TR, E</td><td>Taşı, kopyala, döndür, ölçekle, ofset, kırp, sil</td></tr>
            <tr><td>MI, GRUP, ÇÖZ</td><td>Aynala, grupla, grubu çöz</td></tr>
            <tr><td>MOBİLYA, PROJELER</td><td>Mobilya kitaplığı, kayıtlı çizimler</td></tr>
            <tr><td>METRAJ</td><td>Uzunluk, alan, adet ve yaklaşık maliyet</td></tr>
            <tr><td>DUVAR, DÖŞEME, ÇATI</td><td>2B seçimden katı oluştur</td></tr>
            <tr><td>KUTU, CYL, PRİZMA, PP</td><td>Temel 3B nesneler, push/pull</td></tr>
            <tr><td>U / REDO</td><td>Geri al / yinele</td></tr>
            <tr><td>2B / 3B</td><td>Görünüm değiştir</td></tr>
            <tr><td>YENİ, AÇ, KAYDET, ÖRNEK</td><td>Yeni çizim, dosya aç, kaydet, örnek plan</td></tr>
            <tr><td>x,y veya @dx,dy</td><td>Koordinat girişi (mutlak / göreli)</td></tr>
            <tr><td>50 veya 5&lt;30</td><td>Uzunluk veya açı girişi</td></tr>
            <tr><td>F7 / F8 / F9</td><td>Izgara / ortho / ızgara snap</td></tr>
            <tr><td>Ctrl+Z / Ctrl+Y</td><td>Geri al / yinele</td></tr>
            <tr><td>Ctrl+S / Ctrl+O / Ctrl+N</td><td>Kaydet / aç / yeni</td></tr>
          </tbody>
        </table>
      </Modal>
    );
  }

  return null;
}
