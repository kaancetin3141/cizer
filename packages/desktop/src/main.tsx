import React from 'react';
import { createRoot } from 'react-dom/client';
import { AppShell } from '@cizer/ui';
import { registerTauriIO } from './platform-tauri';

// Tauri native penceresinde çalışıyorsak Kaydet/Aç gerçek dosya diyaloğu kullanır.
void registerTauriIO();

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <React.StrictMode>
      <AppShell />
    </React.StrictMode>,
  );
}
