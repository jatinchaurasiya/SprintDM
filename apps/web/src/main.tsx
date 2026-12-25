import './layers.css';
import './index.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { ErrorBoundary } from './components/ErrorBoundary';

// Ensure browsers with a legacy Workbox PWA service worker drop stale precached bundles.
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  navigator.serviceWorker
    .getRegistrations()
    .then(async (regs) => {
      if (regs.length === 0) return;
      const hadController = Boolean(navigator.serviceWorker.controller);
      await Promise.all(regs.map((reg) => reg.unregister().catch(() => false)));
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((key) => caches.delete(key).catch(() => false)));
      }
      if (hadController) {
        let alreadyPurged = false;
        try {
          alreadyPurged = sessionStorage.getItem('sprintdm_sw_purged') === '1';
          if (!alreadyPurged) {
            sessionStorage.setItem('sprintdm_sw_purged', '1');
          }
        } catch {
          alreadyPurged = true;
        }
        if (!alreadyPurged) {
          window.location.reload();
        }
      }
    })
    .catch(() => undefined);
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
