import React from 'react';
import { createRoot } from 'react-dom/client';
import { AppShell } from '@cizer/ui';
import { registerCapacitorIO } from './platform-capacitor';

// Mobil: dokunmatik düzen (alt araç çubuğu, büyük dokunma alanları) CSS'te
// `@media (pointer: coarse)` ve `(max-width: 900px)` kurallarıyla otomatik uygulanır.
// Native kabukta Kaydet, Documents dizinine yazar (yerel kayıt / offline).
void registerCapacitorIO();

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <React.StrictMode>
      <AppShell />
    </React.StrictMode>,
  );
}
