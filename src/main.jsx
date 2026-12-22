import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import LoginScreen from './components/LoginScreen.jsx';
import { BrandMark } from './components/Header.jsx';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { isAuthConfigured } from './services/supabase';
import { selectDatabaseForUser } from './services/db';
import './index.css';

function Splash({ message }) {
  return (
    <div className="min-h-screen bg-paper-100 flex flex-col items-center justify-center gap-3 p-6 text-center">
      <BrandMark className="w-12 h-12 sm-sticker-bob" />
      {message && <p className="max-w-sm text-sm font-semibold text-ink-600 leading-relaxed">{message}</p>}
    </div>
  );
}

function AuthGate() {
  const { session } = useAuth();

  if (!isAuthConfigured) {
    return <Splash message="Login belum dikonfigurasi. Isi SUPABASE_URL dan SUPABASE_PUBLISHABLE_KEY di .env (atau variabel build Cloudflare), lalu build ulang." />;
  }
  if (session === undefined) return <Splash />;
  if (!session) return <LoginScreen />;

  // Each Google account gets its own local data before the app opens the database.
  selectDatabaseForUser(session.user.id);
  return <App key={session.user.id} />;
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <AuthProvider>
      <AuthGate />
    </AuthProvider>
  </React.StrictMode>
);
