// Metraj ve yaklaşık maliyet
import React, { useState } from 'react';
import { DEFAULT_OPENINGS, OpeningHeights, takeoff, takeoffCSV, takeoffTotal, UnitPrices } from '@cizer/core';
import { store, useApp } from '../store/app';
import { getPlatformIO } from '../platform/platformIO';
import { Modal } from './Dialogs';

export const evplanUrl = new URL('../assets/evplan.webp', import.meta.url).href;
const KEY = 'cizer:birim-fiyat';
const OPENING_KEY = 'cizer:bosluk-yuksekligi';

function readNumbers(key: string): Record<string, number> {
  try {
    const raw = JSON.parse(localStorage.getItem(key) ?? '{}') as Record<string, unknown>;
    return Object.fromEntries(
      Object.entries(raw ?? {}).filter((e): e is [string, number] => typeof e[1] === 'number' && Number.isFinite(e[1]) && e[1] >= 0),
    );
  } catch {
    return {};
  }
}

function writeNumbers(key: string, value: object): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // depolama kapalıysa değerler bu pencere açıkken geçerlidir
  }
}

const tl = (n: number): string => n.toLocaleString('tr-TR', { style: 'currency', currency: 'TRY', maximumFractionDigits: 2 });

export function TakeoffDialog(): React.ReactElement {
  const doc = useApp().state.doc;
  const [openings, setOpenings] = useState<OpeningHeights>(() => ({ ...DEFAULT_OPENINGS, ...readNumbers(OPENING_KEY) }));
  const rows = takeoff(doc, openings);
  const [prices, setPrices] = useState<UnitPrices>(() => readNumbers(KEY));

  const setPrice = (key: string, text: string): void => {
    const n = parseFloat(text);
    const next = { ...prices };
    if (Number.isFinite(n) && n >= 0) next[key] = n;
    else delete next[key];
    setPrices(next);
    writeNumbers(KEY, next);
  };
  const setOpening = (kind: keyof OpeningHeights, text: string): void => {
    const n = parseFloat(text);
    const next = { ...openings, [kind]: Number.isFinite(n) && n >= 0 ? n : DEFAULT_OPENINGS[kind] };
    setOpenings(next);
    writeNumbers(OPENING_KEY, next);
  };
  const save = (): void => {
    void getPlatformIO().saveBlob(new Blob([takeoffCSV(rows, prices)], { type: 'text/csv;charset=utf-8' }), `${doc.name || 'cizim'} metraj.csv`);
  };

  return (
    <Modal title="Metraj ve Maliyet" onClose={() => store.closeDialog()} wide>
      {rows.length === 0 ? (
        <div className="empty-art">
          <img src={evplanUrl} alt="" width={160} height={160} />
          <p>Bu çizimde sayılacak duvar, döşeme ya da mobilya yok. Duvar aracıyla başlayın veya kitaplıktan parça ekleyin.</p>
        </div>
      ) : (
        <>
          <p className="prop-hint">
            Yalnız görünür katmanlar sayılır. Kitaplıktan duvara yerleştirilen kapı ve pencerelerin boşluğu duvar yüzeyinden ve hacminden düşülür. Birim fiyatlar bu cihazda hatırlanır.
          </p>
          <div className="takeoff-openings">
            {([['door', 'Kapı yüksekliği (m)'], ['window', 'Pencere yüksekliği (m)']] as const).map(([kind, label]) => (
              <label key={kind}>
                {label}
                <input type="number" min={0} step="any" inputMode="decimal" defaultValue={openings[kind]} onChange={(e) => setOpening(kind, e.target.value)} />
              </label>
            ))}
            <span className="prop-hint">Düşülmesini istemediğinize 0 yazın.</span>
          </div>
          <table className="takeoff">
            <thead>
              <tr><th>Kalem</th><th className="num">Miktar</th><th className="num">Birim fiyat (TL)</th><th className="num">Tutar</th></tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <React.Fragment key={r.key}>
                  {r.group !== rows[i - 1]?.group && <tr className="takeoff-group"><th colSpan={4} scope="rowgroup">{r.group}</th></tr>}
                  <tr>
                    <td>{r.label}</td>
                    <td className="num">{r.qty.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} {r.unit}</td>
                    <td className="num">
                      {!r.info && (
                        <input type="number" min={0} step="any" inputMode="decimal" aria-label={`${r.label} birim fiyatı`}
                          defaultValue={prices[r.key] ?? ''} placeholder="0" onChange={(e) => setPrice(r.key, e.target.value)} />
                      )}
                    </td>
                    <td className="num">{prices[r.key] ? tl(r.qty * prices[r.key]) : ''}</td>
                  </tr>
                </React.Fragment>
              ))}
            </tbody>
          </table>
          <div className="takeoff-total"><span>Yaklaşık toplam</span><strong>{tl(takeoffTotal(rows, prices))}</strong></div>
          <div className="modal-actions">
            <button type="button" className="primary" onClick={save}>Excel için indir (CSV)</button>
          </div>
        </>
      )}
    </Modal>
  );
}
