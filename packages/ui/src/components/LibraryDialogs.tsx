// Projelerim, şablonlar ve mobilya kitaplığı
import React, { useMemo, useState } from 'react';
import { CizDocument, exportSVG, FURNITURE, furniturePreviewDoc, TEMPLATES } from '@cizer/core';
import { store, useApp } from '../store/app';
import { Modal } from './Dialogs';
import { evplanUrl } from './TakeoffDialog';

/** Çizimin küçük resmi; boş veya bozuk çizimde null */
function thumb(make: () => CizDocument | null, lineScale: number): string | null {
  try {
    const doc = make();
    return doc && `data:image/svg+xml;charset=utf-8,${encodeURIComponent(exportSVG(doc, lineScale))}`;
  } catch {
    return null;
  }
}

function Thumb({ make, lineScale = 5 }: { make: () => CizDocument | null; lineScale?: number }): React.ReactElement | null {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const src = useMemo(() => thumb(make, lineScale), []);
  return src ? <img src={src} alt="" /> : null;
}

export function TemplateCards(): React.ReactElement {
  return (
    <div className="card-grid">
      {TEMPLATES.map((t) => (
        <button key={t.id} type="button" className="card" onClick={() => store.loadTemplate(t.id)}>
          <Thumb make={t.create} />
          <span className="card-title">{t.name}</span>
          <span className="card-note">{t.detail}</span>
        </button>
      ))}
    </div>
  );
}

export function FurnitureDialog(): React.ReactElement {
  const [deg, setDeg] = useState(0);
  const categories = [...new Set(FURNITURE.map((f) => f.category))];
  return (
    <Modal title="Mobilya ve Yapı Kitaplığı" onClose={() => store.closeDialog()} wide>
      <div className="seg-group" role="group" aria-label="Yerleştirme açısı">
        {[0, 90, 180, 270].map((a) => (
          <button key={a} type="button" className={`seg-btn${deg === a ? ' active' : ''}`} aria-pressed={deg === a} onClick={() => setDeg(a)}>
            {a}°
          </button>
        ))}
      </div>
      <p className="prop-hint">Parçayı seçin, sonra planda yerini tıklayın. Gerçek ölçüsünde gelir ve 3B görünümde de çıkar.</p>
      {categories.map((c) => (
        <React.Fragment key={c}>
          <h3 className="library-head">{c}</h3>
          <div className="card-grid">
            {FURNITURE.filter((f) => f.category === c).map((f) => (
              <button key={f.id} type="button" className="card" onClick={() => store.placeFurniture(f.id, (deg * Math.PI) / 180)}>
                <Thumb make={() => furniturePreviewDoc(f.id)} lineScale={8} />
                <span className="card-title">{f.name}</span>
              </button>
            ))}
          </div>
        </React.Fragment>
      ))}
    </Modal>
  );
}

const fmtDate = (t: number): string =>
  new Date(t).toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export function ProjectsDialog(): React.ReactElement {
  useApp(); // kopyalama ve silmeden sonra liste yenilenir
  const [deleting, setDeleting] = useState<string | null>(null);
  const list = store.projects.list();
  const active = store.projects.activeId;
  return (
    <Modal title={`Projelerim (${list.length})`} onClose={() => store.closeDialog()} wide>
      <p className="prop-hint">
        Çizimler bu cihazda, bu tarayıcıda saklanır. Başka cihaza taşımak için Dosya menüsünden JSON olarak kaydedin.
      </p>
      {list.length === 0 && (
        <div className="empty-art">
          <img src={evplanUrl} alt="" width={160} height={160} />
          <p>Henüz kayıtlı çizim yok. Çizmeye başlayınca burada görünür.</p>
        </div>
      )}
      <div className="card-grid">
        {list.map((p) => (
          <div key={p.id} className={`card${p.id === active ? ' current' : ''}`}>
            <button type="button" className="card-open" onClick={() => store.openProject(p.id)}>
              <Thumb make={() => store.projects.load(p.id)} />
              <span className="card-title">{p.name}</span>
              <span className="card-note">{p.id === active ? 'Şu an açık' : fmtDate(p.updatedAt)}</span>
            </button>
            <div className="card-actions">
              {deleting === p.id ? (
                <>
                  <button type="button" className="danger" onClick={() => store.removeProject(p.id)}>Kalıcı sil</button>
                  <button type="button" onClick={() => setDeleting(null)}>Vazgeç</button>
                </>
              ) : (
                <>
                  <button type="button" onClick={() => store.duplicateProject(p.id)}>Kopyala</button>
                  {p.id !== active && <button type="button" onClick={() => setDeleting(p.id)}>Sil</button>}
                </>
              )}
            </div>
          </div>
        ))}
      </div>
      <div className="modal-actions">
        <button type="button" className="primary" onClick={() => store.openDialog('new')}>Yeni Çizim</button>
      </div>
    </Modal>
  );
}
