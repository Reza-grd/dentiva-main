import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { AuthProvider } from './contexts/AuthContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { ToastProvider } from './components/common/ToastNotification';
import { ClinicSettingsProvider } from './contexts/ClinicSettingsContext';
import * as Sentry from '@sentry/react';
import logger from './utils/logger';
import {
  SENSITIVE_KEYS,
  sanitizePII,
  beforeSend,
  buildSentryOptions,
} from './utils/sentryConfig';
import './styles/theme.css';
import './styles/index.css';
import './styles/animations.css';
import './styles/ui-halus.css';

export { SENSITIVE_KEYS, sanitizePII, beforeSend, buildSentryOptions };

const dsn = import.meta.env.VITE_SENTRY_DSN;
const isProd = import.meta.env.PROD;

if (isProd && dsn) {
  Sentry.init(buildSentryOptions(dsn));
  logger.info('[Sentry] Initialized successfully with PII scrubbing in production.');
} else {
  logger.info('[Sentry] Running in fallback safe console-logging mode.');
}

import { PermissionsProvider } from './contexts/PermissionsContext';
import { installDesktopLinkHandler } from './utils/platform';

// Setelah deploy baru, tab lama bisa meminta berkas halaman (chunk) yang sudah tidak ada → layar kosong.
// Muat ulang sekali agar memakai versi terbaru; dijaga agar tidak berulang tanpa henti.
window.addEventListener("vite:preloadError", (e) => {
  const kunci = "dentiva-muat-ulang-chunk";
  try {
    const terakhir = Number(sessionStorage.getItem(kunci) || 0);
    if (Date.now() - terakhir < 30_000) return;
    sessionStorage.setItem(kunci, String(Date.now()));
  } catch { /* penyimpanan dimatikan */ }
  e.preventDefault();
  window.location.reload();
});

installDesktopLinkHandler();

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <PermissionsProvider>
              <ClinicSettingsProvider>
                <App />
              </ClinicSettingsProvider>
            </PermissionsProvider>
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </BrowserRouter>
  </React.StrictMode>
);
