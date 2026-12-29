// Metraj ve yaklaşık maliyet
import React, { useState } from 'react';
import { takeoff, takeoffCSV, takeoffTotal, UnitPrices } from '@cizer/core';
import { store, useApp } from '../store/app';
import { getPlatformIO } from '../platform/platformIO';
import { Modal } from './Dialogs';

export const evplanUrl = new URL('../assets/evplan.webp', import.meta.url).href;
const KEY = 'cizer:birim-fiyat';

function readPrices(): UnitPrices {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, unknown>;
    return Object.fromEntries(
      Object.entries(raw ?? {}).filter((e): e is [string, number] => typeof e[1] === 'number' && Number.isFinite(e[1]) && e[1] >= 0),
    );
  } catch {
    return {};
  }
}

const tl = (n: number): string => n.toLocaleString('tr-TR', { style: 'currency', currency: 'TRY', maximumFractionDigits: 2 });

export function TakeoffDialog(): React.ReactElement {
  const doc = useApp().state.doc;
  const rows = takeoff(doc);
  const [prices, setPrices] = useState(readPrices);

  const setPrice = (key: string, text: string): void => {
    const n = parseFloat(text);
    const next = { ...prices };
    if (Number.isFinite(n) && n >= 0) next[key] = n;
    else delete next[key];
    setPrices(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // depolama kapalıysa fiyatlar bu pencere açıkken geçerlidir
    }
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
            Yalnız görünür katmanlar sayılır. Duvar yüzeyinden kapı ve pencere boşlukları düşülmez. Birim fiyatlar bu cihazda hatırlanır.
          </p>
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
                      <input type="number" min={0} step="any" inputMode="decimal" aria-label={`${r.label} birim fiyatı`}
                        defaultValue={prices[r.key] ?? ''} placeholder="0" onChange={(e) => setPrice(r.key, e.target.value)} />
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
