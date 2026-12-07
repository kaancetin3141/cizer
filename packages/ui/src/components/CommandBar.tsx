// Üst komut satırı: CAD tarzı komut + koordinat/uzunluk girişi
import React, { useEffect, useRef, useState } from 'react';
import { store, useApp } from '../store/app';

export function CommandBar(): React.ReactElement {
  const s = useApp();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [value, setValue] = useState('');
  const [history, setHistory] = useState<string[]>([]);
  const histIdx = useRef(-1);

  // mağazaya odaklama geri araması kaydet
  useEffect(() => {
    store.registerCommandFocus((char) => {
      inputRef.current?.focus();
      if (char) setValue((v) => v + char);
    });
    return () => store.registerCommandFocus(null);
  }, []);

  const submit = () => {
    const text = value;
    setValue('');
    if (text.trim()) {
      setHistory((h) => [...h.slice(-30), text]);
    }
    histIdx.current = -1;
    store.onCommandInput(text);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      submit();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (history.length === 0) return;
      histIdx.current = histIdx.current === -1 ? history.length - 1 : Math.max(0, histIdx.current - 1);
      setValue(history[histIdx.current] ?? '');
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (histIdx.current === -1) return;
      histIdx.current = Math.min(history.length - 1, histIdx.current + 1);
      if (histIdx.current >= history.length - 1) {
        histIdx.current = -1;
        setValue('');
      } else {
        setValue(history[histIdx.current] ?? '');
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setValue('');
      inputRef.current?.blur();
      store.onGlobalKeyDown(new KeyboardEvent('keydown', { key: 'Escape' }));
    }
    e.stopPropagation();
  };

  return (
    <div className="command-bar" role="combobox" aria-label="Komut satırı">
      <span className="command-prompt" title={s.state.prompt}>
        {s.state.prompt || 'Komut:'}
      </span>
      <span className="command-marker">{">"}</span>
      <input
        ref={inputRef}
        className="command-input"
        value={value}
        placeholder="komut, koordinat (x,y) veya @dx,dy ..."
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={onKeyDown}
        autoComplete="off"
        spellCheck={false}
        aria-label="Komut girişi"
      />
    </div>
  );
}
