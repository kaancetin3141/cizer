/// <reference types="vite/client" />
import React from 'react';
import { createRoot } from 'react-dom/client';
import { AppShell } from '@cizer/ui';

function App(): React.ReactElement {
  return <AppShell />;
}

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  );
}

// Service Worker: yalnızca üretim derlemesinde ve en üst pencerede (iframe önizlemede değil)
if ('serviceWorker' in navigator && import.meta.env.PROD && window.self === window.top) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js', { scope: './' }).catch(() => {
      // çevrimdışı destek kurulamadı; uygulama yine de çalışır
    });
  });
}
