import React, { useEffect, useState } from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import LoginScreen from './components/LoginScreen.jsx';
import { BrandMark } from './components/Header.jsx';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { isAuthConfigured, initSupabase } from './services/supabase';
import { selectDatabaseForUser } from './services/db';
import { startSync } from './services/cloudSync';
import { selectSettingsForUser } from './services/settingsOwner';
import { captureReferralFromUrl } from './services/accountApi';
import LegalPage, { legalPageFromPath } from './components/LegalPages.jsx';
import { loadRuntimeConfig } from './services/runtimeConfig';
import { initMonitoring, setMonitoringUser } from './services/monitoring';
import PageBoundary from './components/PageBoundary.jsx';
import { registerServiceWorker } from './services/pwa';
import { applyStoredPalette } from './services/palette';
import './index.css';

applyStoredPalette();

function Splash({ message }) {
  return (
    <div className="min-h-screen bg-paper-100 flex flex-col items-center justify-center gap-3 p-6 text-center">
      <BrandMark className="w-12 h-12 sm-sticker-bob" />
      {message && <p className="max-w-sm text-sm font-semibold text-ink-600 leading-relaxed">{message}</p>}
    </div>
  );
}

/** Opens this account's local data, pulls its cloud copy, then shows the app. */
function SyncedApp({ userId }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let alive = true;
    selectDatabaseForUser(userId);
    selectSettingsForUser(userId);
    setMonitoringUser(userId);
    let stopGcal = null;
    startSync(userId).finally(() => {
      if (!alive) return;
      setReady(true);
      import('./services/gcalClient')
        .then((m) => {
          if (alive) stopGcal = m.startGcalAutoSync(userId);
        })
        .catch(() => {});
    });
    return () => {
      alive = false;
      stopGcal?.();
    };
  }, [userId]);
  if (!ready) return <Splash message="Menyiapkan datamu..." />;
  return <App />;
}

function AuthGate() {
  const { session } = useAuth();

  if (!isAuthConfigured) {
    return <Splash message="Login belum bisa dimuat. Cek koneksi lalu muat ulang. Kalau masih muncul, isi SUPABASE_URL dan SUPABASE_PUBLISHABLE_KEY di variabel Worker Cloudflare (atau .env saat lokal)." />;
  }
  if (session === undefined) return <Splash />;
  if (!session) return <LoginScreen />;

  return <SyncedApp key={session.user.id} userId={session.user.id} />;
}

captureReferralFromUrl();

loadRuntimeConfig().then((cfg) => initMonitoring({ dsn: cfg?.sentryDsn, release: __ARA_VERSION__, environment: cfg?.environment }));
registerServiceWorker();

const legalPage = legalPageFromPath(window.location.pathname);

if (legalPage) {
  ReactDOM.createRoot(document.getElementById('root')).render(
    <React.StrictMode>
      <LegalPage page={legalPage} />
    </React.StrictMode>
  );
} else initSupabase().finally(() => {
  ReactDOM.createRoot(document.getElementById('root')).render(
    <React.StrictMode>
      <PageBoundary name="root">
        <AuthProvider>
          <AuthGate />
        </AuthProvider>
      </PageBoundary>
    </React.StrictMode>
  );
});
